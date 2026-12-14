-- =====================================================================
-- WhatsApp: @usuario, clientes sin número y mensajes que WhatsApp no pasa.
--
-- 1. Los mensajes que salen (también los respondidos desde el celular)
--    traen el @usuario del propio negocio. Se guardaba como si fuera el
--    del cliente (p. ej. "@donseguritocali" en el chat de un cliente). Ahora
--    el @usuario solo se toma de los mensajes del cliente y nunca uno de
--    los del negocio (configuracion_negocio.wa_usuarios_propios).
-- 2. El id de WhatsApp ("CO.1739…") ya no se guarda como nombre.
-- 3. Se corrigen los chats y contactos que quedaron mal.
-- 4. Los mensajes que WhatsApp no entrega quedan con un aviso corto.
-- =====================================================================

alter table public.configuracion_negocio
  add column if not exists wa_usuarios_propios text[] not null default '{}';
comment on column public.configuracion_negocio.wa_usuarios_propios is
  'Nombres de usuario de WhatsApp del propio negocio (sin @). Nunca se ponen en el chat de un cliente.';

update public.configuracion_negocio
set wa_usuarios_propios = array(select distinct u from unnest(wa_usuarios_propios || array['donseguritocali', 'donseguritoserviciotecnico']) u)
where id = 1;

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
  -- Tampoco el id de WhatsApp ("CO.1739793537494796") que a veces llega como nombre.
  v_nombre text := case when p_nombre ~ '[[:alpha:]]' and trim(p_nombre) !~ '^[A-Z]{2}\.[0-9A-Za-z]+$' then trim(p_nombre) end;
  -- El @usuario del cliente solo sale de sus mensajes: en los que salen viene
  -- el del propio negocio, y ese nunca se guarda en el chat de un cliente.
  v_usuario text := case when p_direccion = 'entrante' then nullif(trim(both from ltrim(trim(p_usuario), '@')), '') end;
begin
  if v_usuario is not null and exists (
    select 1 from public.configuracion_negocio n where lower(v_usuario) = any (select lower(u) from unnest(n.wa_usuarios_propios) u)
  ) then
    v_usuario := null;
  end if;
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
    values (v_tel, p_usuario_id, v_usuario, v_nombre)
    returning id into v_conv;
  else
    update public.wa_conversaciones c set
      telefono = coalesce(c.telefono, case when not exists (select 1 from public.wa_conversaciones o where o.telefono = v_tel) then v_tel end),
      wa_usuario_id = coalesce(c.wa_usuario_id, case when not exists (select 1 from public.wa_conversaciones o where o.wa_usuario_id = p_usuario_id) then p_usuario_id end),
      usuario = coalesce(v_usuario, c.usuario),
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

-- ---------------------------------------------------------------------
-- Datos que quedaron mal
-- ---------------------------------------------------------------------
-- Contactos que quedaron con el @usuario del negocio como nombre: el nombre
-- de WhatsApp del chat o, si no hay, el número.
update public.clientes cl set nombre = coalesce(
    (select nullif(trim(w.nombre), '') from public.wa_conversaciones w
     where w.telefono = cl.telefono_whatsapp and w.nombre !~ '^[A-Z]{2}\.[0-9A-Za-z]+$' limit 1),
    private.telefono_bonito(cl.telefono_whatsapp))
from public.configuracion_negocio n
where n.id = 1
  and cl.telefono_whatsapp is not null
  and lower(ltrim(trim(cl.nombre), '@')) = any (select lower(u) from unnest(n.wa_usuarios_propios) u);

update public.wa_conversaciones c set usuario = null
from public.configuracion_negocio n
where n.id = 1 and lower(c.usuario) = any (select lower(u) from unnest(n.wa_usuarios_propios) u);

update public.wa_conversaciones set nombre = null where nombre ~ '^[A-Z]{2}\.[0-9A-Za-z]+$';

-- Aviso corto para lo que WhatsApp no entrega (el chat lo muestra como nota).
update public.wa_mensajes set texto = 'Mensaje que WhatsApp no pasa al CRM (míralo en el celular)'
where tipo in ('unsupported', 'errors');
update public.wa_mensajes set texto = '📎 Archivo que WhatsApp no pasó al CRM' where tipo = 'media_placeholder' and texto is null;
update public.wa_mensajes set texto = '🚫 Mensaje eliminado' where tipo = 'revoke';

update public.wa_conversaciones c set ultimo_texto = (
    select left(coalesce(m.texto, ''), 200) from public.wa_mensajes m where m.conversacion_id = c.id order by m.enviado_at desc limit 1)
where c.ultimo_texto like 'Mensaje que WhatsApp no deja ver aquí%' or c.ultimo_texto = '[Revoke message]';
