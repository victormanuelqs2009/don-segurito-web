-- =====================================================================
-- WhatsApp: cada chat es un cliente, y un chat nuevo es un lead.
--
-- 1. Cuando un cliente escribe (en vivo, no al traer el historial):
--    - si su número no es cliente, se crea el cliente;
--    - si no tiene una orden abierta ni una creada en los últimos 15 días,
--      se crea un lead (orden en "lead_nuevo") con el primer mensaje, la
--      campaña del chat y el equipo adivinado (nevera / lavadora / otro).
-- 2. Los chats que ya existían y tienen número quedan como clientes y lead.
-- Los chats sin número visible (solo @usuario) no se vuelven clientes.
-- =====================================================================

create or replace function private.tipo_equipo_de_texto(p_texto text)
returns public.tipo_equipo
language sql
immutable
set search_path = ''
as $$
  select case
    when p_texto ~* '(nevera|nevec|refri|congelador|frigo)' then 'nevera'::public.tipo_equipo
    when p_texto ~* '(lavadora|lavaseca|secadora|centr[ií]fug|lava ?y ?seca)' then 'lavadora'::public.tipo_equipo
    else 'otro'::public.tipo_equipo
  end;
$$;

-- Campaña por el mensaje que trae el botón del anuncio o la web (el mismo
-- que en Campañas > mensaje de WhatsApp). Sirve para los chats viejos.
create or replace function private.normalizar_texto(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(regexp_replace(regexp_replace(lower(translate(coalesce(p, ''), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')), '[^a-z0-9 ]', ' ', 'g'), '\s+', ' ', 'g'));
$$;

create or replace function private.campana_de_texto(p_texto text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
  from public.campanas c
  where length(private.normalizar_texto(c.mensaje_whatsapp)) >= 8
    and private.normalizar_texto(p_texto) like '%' || private.normalizar_texto(c.mensaje_whatsapp) || '%'
  order by c.activa desc, length(c.mensaje_whatsapp) desc
  limit 1;
$$;

/** Crea el cliente del chat si falta y devuelve su id. */
create or replace function private.wa_cliente_de_chat(p_conv uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_cliente uuid;
begin
  select * into c from public.wa_conversaciones where id = p_conv;
  if c.id is null or c.telefono is null then
    return null;
  end if;
  if c.cliente_id is not null then
    return c.cliente_id;
  end if;
  select id into v_cliente from public.clientes where telefono_whatsapp = c.telefono;
  if v_cliente is null then
    insert into public.clientes (nombre, telefono_whatsapp, campana_id, notas)
    values (
      coalesce(nullif(trim(c.nombre), ''), 'WhatsApp ' || right(c.telefono, 10)),
      c.telefono,
      c.campana_id,
      'Creado desde WhatsApp'
    )
    returning id into v_cliente; -- el trigger clientes_unir_whatsapp une el chat
  end if;
  update public.wa_conversaciones set cliente_id = v_cliente where id = p_conv and cliente_id is null;
  return v_cliente;
end;
$$;

create or replace function private.tg_wa_auto_lead()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv record;
  v_cliente uuid;
  v_valor_revision integer;
begin
  if coalesce(current_setting('wa.importando', true), '') = '1' then
    return new; -- historial: lo hace wa_importar_historial al final
  end if;
  v_cliente := private.wa_cliente_de_chat(new.conversacion_id);
  if v_cliente is null then
    return new;
  end if;
  -- Ya lo estamos atendiendo (orden abierta) o lo atendimos hace poco.
  if exists (
    select 1 from public.ordenes o
    where o.cliente_id = v_cliente
      and (o.etapa not in ('cobrado', 'perdido') or o.created_at > now() - interval '15 days')
  ) then
    return new;
  end if;

  select * into v_conv from public.wa_conversaciones where id = new.conversacion_id;
  select valor_revision_predeterminado into v_valor_revision from public.configuracion_negocio where id = 1;
  insert into public.ordenes (cliente_id, campana_id, tipo_equipo, equipo_o_problema, etapa, valor_revision)
  values (
    v_cliente,
    v_conv.campana_id,
    private.tipo_equipo_de_texto(new.texto),
    left(coalesce(nullif(trim(new.texto), ''), 'Escribió por WhatsApp'), 500),
    'lead_nuevo',
    coalesce(v_valor_revision, 30000)
  );
  return new;
end;
$$;

create trigger wa_auto_lead
  after insert on public.wa_mensajes
  for each row when (new.direccion = 'entrante')
  execute function private.tg_wa_auto_lead();

/**
 * Contacto y lead de un chat a partir de su historial: el lead queda con la
 * fecha y el texto del primer mensaje del cliente. Misma regla que en vivo.
 */
create or replace function private.wa_lead_de_historial(p_conv uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente uuid;
  v_texto text;
  v_primero timestamptz;
  v_campana uuid;
  v_valor_revision integer;
begin
  v_cliente := private.wa_cliente_de_chat(p_conv);
  if v_cliente is null then
    return;
  end if;
  select m.texto, m.enviado_at into v_texto, v_primero
  from public.wa_mensajes m
  where m.conversacion_id = p_conv and m.direccion = 'entrante'
  order by m.enviado_at
  limit 1;
  if v_primero is null then
    return; -- solo le escribimos nosotros: queda como contacto
  end if;
  if exists (
    select 1 from public.ordenes o
    where o.cliente_id = v_cliente
      and (o.etapa not in ('cobrado', 'perdido') or o.created_at > v_primero - interval '15 days')
  ) then
    return;
  end if;
  select campana_id into v_campana from public.wa_conversaciones where id = p_conv;
  if v_campana is null then
    v_campana := private.campana_de_texto(v_texto);
    if v_campana is not null then
      update public.wa_conversaciones set campana_id = v_campana where id = p_conv and campana_id is null;
      update public.clientes set campana_id = v_campana where id = v_cliente and campana_id is null;
    end if;
  end if;
  select valor_revision_predeterminado into v_valor_revision from public.configuracion_negocio where id = 1;
  insert into public.ordenes (cliente_id, campana_id, tipo_equipo, equipo_o_problema, etapa, valor_revision, created_at)
  values (
    v_cliente,
    v_campana,
    private.tipo_equipo_de_texto(v_texto),
    left(coalesce(nullif(trim(v_texto), ''), 'Escribió por WhatsApp'), 500),
    'lead_nuevo',
    coalesce(v_valor_revision, 30000),
    v_primero
  );
end;
$$;

-- Los chats que ya existían (con número) quedan como contacto y lead.
do $$
declare
  r record;
begin
  for r in select id from public.wa_conversaciones where telefono is not null loop
    perform private.wa_lead_de_historial(r.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Traer el historial: el lead sale del primer mensaje, no de cada uno.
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
  i integer;
begin
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') <> 'service_role'
     and not private.es_admin() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;
  -- Mensaje por mensaje no se crean leads; al final, uno por chat.
  perform set_config('wa.importando', '1', true);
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
  perform set_config('wa.importando', '', true);
  for i in 1 .. coalesce(array_length(v_convs, 1), 0) loop
    perform private.wa_lead_de_historial(v_convs[i]);
  end loop;
  return n;
end;
$$;

revoke execute on function public.wa_importar_historial(jsonb) from anon, public;
grant execute on function public.wa_importar_historial(jsonb) to authenticated, service_role;
