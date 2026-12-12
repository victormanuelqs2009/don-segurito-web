-- =====================================================================
-- WhatsApp: responder citando, asignar chats y etiquetas.
--
-- 1. wa_mensajes.responde_a: wamid del mensaje que se cita.
-- 2. wa_conversaciones.asignado_a (quién lo atiende) y etiquetas.
-- 3. wa_registrar_mensaje() e wa_importar_historial() guardan la cita.
-- =====================================================================

alter table public.wa_mensajes add column responde_a text;

alter table public.wa_conversaciones
  add column asignado_a uuid references public.profiles (id) on delete set null,
  add column etiquetas text[] not null default '{}';

create index wa_conversaciones_asignado_idx on public.wa_conversaciones (asignado_a);

grant update (asignado_a, etiquetas) on public.wa_conversaciones to authenticated;

-- Máximo 10 etiquetas cortas por chat.
alter table public.wa_conversaciones add constraint wa_conversaciones_etiquetas_check
  check (cardinality(etiquetas) <= 10 and array_to_string(etiquetas, '') !~ '[[:cntrl:]]');

drop function public.wa_registrar_mensaje(text, text, text, timestamptz, text, text, text, text, text, text, text, text, text, uuid, uuid, text, text, text, boolean);

create or replace function public.wa_registrar_mensaje(
  p_telefono text,
  p_wamid text,
  p_direccion text,
  p_enviado_at timestamptz,
  p_tipo text default 'text',
  p_texto text default null,
  p_media_url text default null,
  p_estado text default null,
  p_error text default null,
  p_origen text default null,
  p_nombre text default null,
  p_anuncio_id text default null,
  p_anuncio_titulo text default null,
  p_campana_id uuid default null,
  p_enviado_por uuid default null,
  p_usuario_id text default null,
  p_usuario text default null,
  p_kapso_conversacion_id text default null,
  p_contar_no_leido boolean default true,
  p_responde_a text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tel text := public.normalizar_telefono(p_telefono);
  v_conv uuid;
  v_nuevo boolean;
  v_estado text := coalesce(p_estado, case when p_direccion = 'entrante' then 'recibido' else 'enviado' end);
  v_campana uuid;
  -- Nombres como "." o ".." no sirven: solo se guarda si tiene letras.
  v_nombre text := case when p_nombre ~ '[[:alpha:]]' then trim(p_nombre) end;
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') <> 'service_role'
     and not private.es_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  if v_tel !~ '^[0-9]{7,15}$' then
    v_tel := null;
  end if;
  p_usuario_id := nullif(trim(p_usuario_id), '');
  if v_tel is null and p_usuario_id is null then
    raise exception 'Falta el teléfono o el usuario de WhatsApp' using errcode = '23514';
  end if;
  if coalesce(p_wamid, '') = '' or p_direccion not in ('entrante', 'saliente') then
    raise exception 'Mensaje inválido' using errcode = '23514';
  end if;

  -- El chat se busca por teléfono y, si no, por el usuario de WhatsApp.
  select c.id into v_conv from public.wa_conversaciones c
  where (v_tel is not null and c.telefono = v_tel) or (p_usuario_id is not null and c.wa_usuario_id = p_usuario_id)
  order by (c.telefono is not distinct from v_tel) desc
  limit 1;

  if v_conv is null then
    insert into public.wa_conversaciones (telefono, wa_usuario_id, usuario, nombre)
    values (v_tel, p_usuario_id, nullif(trim(p_usuario), ''), v_nombre)
    returning id into v_conv;
  else
    update public.wa_conversaciones c set
      telefono = coalesce(c.telefono, case when not exists (select 1 from public.wa_conversaciones o where o.telefono = v_tel) then v_tel end),
      wa_usuario_id = coalesce(c.wa_usuario_id, case when not exists (select 1 from public.wa_conversaciones o where o.wa_usuario_id = p_usuario_id) then p_usuario_id end),
      usuario = coalesce(nullif(trim(p_usuario), ''), c.usuario),
      nombre = coalesce(v_nombre, c.nombre)
    where c.id = v_conv;
  end if;

  -- Unir con el cliente, el anuncio y la campaña (solo si aún no lo están).
  if p_anuncio_id is not null then
    v_campana := private.campana_de_anuncio(p_anuncio_id);
  end if;
  update public.wa_conversaciones c set
    cliente_id = coalesce(c.cliente_id, (select cl.id from public.clientes cl where cl.telefono_whatsapp = c.telefono)),
    anuncio_id = coalesce(c.anuncio_id, p_anuncio_id),
    anuncio_titulo = coalesce(c.anuncio_titulo, p_anuncio_titulo),
    campana_id = coalesce(c.campana_id, v_campana, p_campana_id),
    kapso_conversacion_id = coalesce(nullif(trim(p_kapso_conversacion_id), ''), c.kapso_conversacion_id)
  where c.id = v_conv;

  insert into public.wa_mensajes (conversacion_id, wamid, direccion, tipo, texto, media_url, estado, error, origen, enviado_por, enviado_at, responde_a)
  values (v_conv, p_wamid, p_direccion, coalesce(p_tipo, 'text'), p_texto, p_media_url, v_estado, p_error, p_origen, p_enviado_por, coalesce(p_enviado_at, now()), nullif(trim(p_responde_a), ''))
  on conflict (wamid) do update set
    texto = coalesce(excluded.texto, public.wa_mensajes.texto),
    media_url = coalesce(excluded.media_url, public.wa_mensajes.media_url),
    responde_a = coalesce(public.wa_mensajes.responde_a, excluded.responde_a),
    origen = coalesce(public.wa_mensajes.origen, excluded.origen),
    enviado_por = coalesce(public.wa_mensajes.enviado_por, excluded.enviado_por),
    error = coalesce(excluded.error, public.wa_mensajes.error),
    -- El estado nunca retrocede (leído no vuelve a entregado), salvo si falla.
    estado = case
      when excluded.estado = 'fallido' then 'fallido'
      when array_position(array['pendiente','enviado','entregado','leido'], excluded.estado)
         > coalesce(array_position(array['pendiente','enviado','entregado','leido'], public.wa_mensajes.estado), 0)
        then excluded.estado
      else public.wa_mensajes.estado
    end
  returning (xmax = 0) into v_nuevo;

  if v_nuevo then
    update public.wa_conversaciones c set
      ultimo_texto = case when c.ultimo_at is null or p_enviado_at >= c.ultimo_at then left(coalesce(p_texto, ''), 200) else c.ultimo_texto end,
      ultimo_at = greatest(c.ultimo_at, p_enviado_at),
      ultimo_entrante_at = case when p_direccion = 'entrante' then greatest(c.ultimo_entrante_at, p_enviado_at) else c.ultimo_entrante_at end,
      no_leidos = case
        when not p_contar_no_leido then c.no_leidos
        when p_direccion = 'entrante' then c.no_leidos + 1
        else 0
      end
    where c.id = v_conv;
  end if;

  return v_conv;
end;
$$;

revoke execute on function public.wa_registrar_mensaje(text, text, text, timestamptz, text, text, text, text, text, text, text, text, text, uuid, uuid, text, text, text, boolean, text) from anon, public;
grant execute on function public.wa_registrar_mensaje(text, text, text, timestamptz, text, text, text, text, text, text, text, text, text, uuid, uuid, text, text, text, boolean, text) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Importar historial (ahora también guarda la cita).
-- ---------------------------------------------------------------------
create or replace function public.wa_importar_historial(p_mensajes jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  m jsonb;
  v_conv uuid;
  v_convs uuid[] := '{}';
  n integer := 0;
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') <> 'service_role'
     and not private.es_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  for m in select * from jsonb_array_elements(coalesce(p_mensajes, '[]'::jsonb)) loop
    begin
    v_conv := public.wa_registrar_mensaje(
      p_telefono => m ->> 'telefono',
      p_wamid => m ->> 'wamid',
      p_direccion => m ->> 'direccion',
      p_enviado_at => (m ->> 'enviado_at')::timestamptz,
      p_tipo => m ->> 'tipo',
      p_texto => m ->> 'texto',
      p_media_url => m ->> 'media_url',
      p_estado => m ->> 'estado',
      p_error => m ->> 'error',
      p_origen => m ->> 'origen',
      p_nombre => m ->> 'nombre',
      p_usuario_id => m ->> 'usuario_id',
      p_usuario => m ->> 'usuario',
      p_kapso_conversacion_id => m ->> 'kapso_conversacion_id',
      p_contar_no_leido => false,
      p_responde_a => m ->> 'responde_a'
    );
    if not v_conv = any(v_convs) then v_convs := v_convs || v_conv; end if;
    n := n + 1;
    exception when check_violation then
      null; -- un mensaje sin teléfono ni usuario se salta; los demás sí se guardan
    end;
  end loop;
  update public.wa_conversaciones set historial_at = now() where id = any(v_convs);
  return n;
end;
$$;

revoke execute on function public.wa_importar_historial(jsonb) from anon, public;
grant execute on function public.wa_importar_historial(jsonb) to authenticated, service_role;
