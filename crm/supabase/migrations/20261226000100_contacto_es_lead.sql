-- =====================================================================
-- El contacto es el lead; la orden nace cuando se agenda.
--
-- 1. Un chat de WhatsApp crea solo el contacto (con su campaña), ya no
--    una orden. Al traer el historial, igual.
-- 2. Se quitan las órdenes que se crearon solas desde WhatsApp y nadie
--    tocó (en "Lead nuevo", sin técnico, sin abonos, repuestos ni fotos),
--    y la numeración sigue desde la última orden real.
-- 3. Los contactos de WhatsApp quedan con la fecha de su primer mensaje.
-- 4. Finanzas y Campañas cuentan como leads los contactos nuevos (antes
--    eran las órdenes nuevas).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Nombre del contacto: el de su perfil de WhatsApp, si no su @usuario, y
-- si no el número (312 246 9526). Se reemplaza cuando llega uno mejor.
-- ---------------------------------------------------------------------
create or replace function private.telefono_bonito(p_tel text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_tel ~ '^57[0-9]{10}$' then substr(p_tel, 3, 3) || ' ' || substr(p_tel, 6, 3) || ' ' || substr(p_tel, 9, 4)
    else '+' || p_tel
  end;
$$;

create or replace function private.wa_cliente_de_chat(p_conv uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_cliente uuid;
  v_nombre text;
begin
  select * into c from public.wa_conversaciones where id = p_conv;
  if c.id is null or c.telefono is null then
    return null;
  end if;
  v_nombre := coalesce(nullif(trim(c.nombre), ''), nullif(trim(c.usuario), ''));
  v_cliente := c.cliente_id;
  if v_cliente is null then
    select id into v_cliente from public.clientes where telefono_whatsapp = c.telefono;
  end if;
  if v_cliente is null then
    insert into public.clientes (nombre, telefono_whatsapp, campana_id, notas)
    values (coalesce(v_nombre, private.telefono_bonito(c.telefono)), c.telefono, c.campana_id, 'Creado desde WhatsApp')
    returning id into v_cliente; -- el trigger clientes_unir_whatsapp une el chat
  elsif v_nombre is not null then
    -- Solo se cambia un nombre provisional (el número), nunca uno escrito a mano.
    update public.clientes set nombre = v_nombre
    where id = v_cliente
      and (nombre = private.telefono_bonito(telefono_whatsapp) or nombre = 'WhatsApp ' || right(telefono_whatsapp, 10));
  end if;
  update public.wa_conversaciones set cliente_id = v_cliente where id = p_conv and cliente_id is null;
  return v_cliente;
end;
$$;

-- Los que quedaron como "WhatsApp 3xx...": nombre de WhatsApp o el número.
update public.clientes cl set nombre = coalesce(
    (select coalesce(nullif(trim(w.nombre), ''), nullif(trim(w.usuario), '')) from public.wa_conversaciones w where w.telefono = cl.telefono_whatsapp limit 1),
    private.telefono_bonito(cl.telefono_whatsapp))
where cl.nombre = 'WhatsApp ' || right(cl.telefono_whatsapp, 10);

-- Chats sin nombre: se vuelven a traer (el botón o al abrirlos) para tomar
-- el nombre del perfil, que Kapso trae en cada mensaje.
update public.wa_conversaciones set historial_at = null where nombre is null and telefono is not null;

/** Contacto de un chat: lo crea si falta, con la campaña (por anuncio o texto) y la fecha del primer mensaje. */
create or replace function private.wa_contacto_de_chat(p_conv uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente uuid;
  v_texto text;
  v_primero timestamptz;
  v_campana uuid;
begin
  v_cliente := private.wa_cliente_de_chat(p_conv);
  if v_cliente is null then
    return null;
  end if;
  select m.texto, m.enviado_at into v_texto, v_primero
  from public.wa_mensajes m
  where m.conversacion_id = p_conv
  order by (m.direccion = 'entrante') desc, m.enviado_at
  limit 1;
  select campana_id into v_campana from public.wa_conversaciones where id = p_conv;
  if v_campana is null and v_texto is not null then
    v_campana := private.campana_de_texto(v_texto);
    if v_campana is not null then
      update public.wa_conversaciones set campana_id = v_campana where id = p_conv and campana_id is null;
    end if;
  end if;
  update public.clientes c set
    campana_id = coalesce(c.campana_id, v_campana),
    created_at = case when c.notas = 'Creado desde WhatsApp' and v_primero < c.created_at then v_primero else c.created_at end
  where c.id = v_cliente;
  return v_cliente;
end;
$$;

-- En vivo: solo el contacto.
create or replace function private.tg_wa_auto_lead()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('wa.importando', true), '') <> '1' then
    perform private.wa_contacto_de_chat(new.conversacion_id);
  end if;
  return new;
end;
$$;

drop function private.wa_lead_de_historial(uuid);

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
  -- Un contacto por chat (con la fecha y la campaña del primer mensaje).
  for i in 1 .. coalesce(array_length(v_convs, 1), 0) loop
    perform private.wa_contacto_de_chat(v_convs[i]);
  end loop;
  return n;
end;
$$;

revoke execute on function public.wa_importar_historial(jsonb) from anon, public;
grant execute on function public.wa_importar_historial(jsonb) to authenticated, service_role;

-- Quitar las órdenes automáticas que nadie tocó.
delete from public.ordenes o
using public.clientes c
where c.id = o.cliente_id
  and c.notas = 'Creado desde WhatsApp'
  and o.etapa = 'lead_nuevo'
  and o.tecnico_id is null
  and o.fecha_revision is null
  and not exists (select 1 from public.orden_pagos p where p.orden_id = o.id)
  and not exists (select 1 from public.orden_repuestos r where r.orden_id = o.id)
  and not exists (select 1 from public.orden_fotos f where f.orden_id = o.id);

-- La numeración sigue desde la última orden que queda.
select setval(
  pg_get_serial_sequence('public.ordenes', 'numero'),
  greatest((select max(numero) from public.ordenes), 1000),
  (select max(numero) from public.ordenes) is not null
);

-- Contactos de WhatsApp con la fecha y la campaña de su primer mensaje.
do $$
declare
  r record;
begin
  for r in select id from public.wa_conversaciones where cliente_id is not null loop
    perform private.wa_contacto_de_chat(r.id);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Leads = contactos nuevos.
-- ---------------------------------------------------------------------
create or replace function public.resumen_financiero(p_desde date, p_hasta date)
returns table (
  ingresos bigint,
  costo_repuestos bigint,
  comisiones bigint,
  utilidad_ordenes bigint,
  pauta bigint,
  otros_gastos bigint,
  utilidad_neta bigint,
  ordenes_cobradas integer,
  leads integer
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not private.es_admin() then
    raise exception 'Solo un administrador puede ver las finanzas' using errcode = '42501';
  end if;

  return query
  with cobradas as (
    select o.total_cobrado as tc, o.costo_repuestos as cr, coalesce(o.comision_tecnico, 0) as comision
    from public.ordenes o
    where o.etapa = 'cobrado'
      and (o.fecha_cobro at time zone 'America/Bogota')::date between p_desde and p_hasta
  ),
  g as (
    select
      coalesce(sum(gs.valor) filter (where gs.categoria = 'pauta'), 0)::bigint as gp,
      coalesce(sum(gs.valor) filter (where gs.categoria <> 'pauta'), 0)::bigint as otros
    from public.gastos gs
    where gs.fecha between p_desde and p_hasta
  ),
  c as (
    select
      coalesce(sum(cb.tc), 0)::bigint as total,
      coalesce(sum(cb.cr), 0)::bigint as costo,
      coalesce(sum(cb.comision), 0)::bigint as com,
      count(*)::integer as n
    from cobradas cb
  )
  select
    c.total,
    c.costo,
    c.com,
    c.total - c.costo - c.com,
    g.gp,
    g.otros,
    c.total - c.costo - c.com - g.gp - g.otros,
    c.n,
    (select count(*)::integer from public.clientes cl
      where (cl.created_at at time zone 'America/Bogota')::date between p_desde and p_hasta)
  from c, g;
end;
$$;

create or replace function public.finanzas_por_campana(p_desde date, p_hasta date)
returns table (
  campana_id uuid,
  nombre text,
  plataforma public.plataforma_campana,
  activa boolean,
  leads integer,
  cobradas integer,
  ingresos bigint,
  utilidad_ordenes bigint,
  pauta bigint,
  conversaciones bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not private.es_admin() then
    raise exception 'Solo un administrador puede ver las finanzas' using errcode = '42501';
  end if;

  return query
  with base as (
    select c.id as cid, c.nombre as cnombre, c.plataforma as cplat, c.activa as cact from public.campanas c
    union all
    select null::uuid, 'Sin campaña', null::public.plataforma_campana, true
  ),
  l as (
    -- Leads: contactos nuevos.
    select cl.campana_id as cid, count(*)::integer as n
    from public.clientes cl
    where (cl.created_at at time zone 'America/Bogota')::date between p_desde and p_hasta
    group by cl.campana_id
  ),
  v as (
    select o.campana_id as cid,
           count(*)::integer as n,
           sum(o.total_cobrado)::bigint as ing,
           sum(o.total_cobrado - o.costo_repuestos - coalesce(o.comision_tecnico, 0))::bigint as util
    from public.ordenes o
    where o.etapa = 'cobrado'
      and (o.fecha_cobro at time zone 'America/Bogota')::date between p_desde and p_hasta
    group by o.campana_id
  ),
  p as (
    select g.campana_id as cid, sum(g.valor)::bigint as total
    from public.gastos g
    where g.categoria = 'pauta' and g.fecha between p_desde and p_hasta
    group by g.campana_id
  ),
  cv as (
    select private.campana_de_anuncio(m.ad_id, m.adset_id, m.campaign_id) as cid, sum(m.conversaciones)::bigint as n
    from public.meta_gasto_anuncio m
    where m.fecha between p_desde and p_hasta
    group by 1
  )
  select b.cid, b.cnombre, b.cplat, b.cact,
         coalesce(l.n, 0), coalesce(v.n, 0), coalesce(v.ing, 0), coalesce(v.util, 0), coalesce(p.total, 0), coalesce(cv.n, 0)
  from base b
  left join l on l.cid is not distinct from b.cid
  left join v on v.cid is not distinct from b.cid
  left join p on p.cid is not distinct from b.cid
  left join cv on cv.cid is not distinct from b.cid
  where b.cact or coalesce(l.n, 0) + coalesce(v.n, 0) + coalesce(p.total, 0) + coalesce(cv.n, 0) > 0
  order by coalesce(v.ing, 0) desc, coalesce(p.total, 0) desc, b.cnombre;
end;
$$;

create or replace function public.campanas_diario(p_desde date, p_hasta date)
returns table (
  fecha date,
  inversion bigint,
  impresiones bigint,
  clics bigint,
  conversaciones bigint,
  leads integer,
  revisiones integer,
  ventas integer,
  ingresos bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not private.es_admin() then
    raise exception 'Solo un administrador puede ver las campañas' using errcode = '42501';
  end if;
  if p_hasta < p_desde or p_hasta - p_desde > 800 then
    raise exception 'Rango de fechas inválido' using errcode = '22023';
  end if;

  return query
  with dias as (
    select d::date as dia from generate_series(p_desde, p_hasta, interval '1 day') d
  ),
  meta as (
    select m.fecha as dia,
           sum(m.valor)::bigint as inv,
           sum(m.impresiones)::bigint as imp,
           sum(m.clics)::bigint as cli,
           sum(m.conversaciones)::bigint as conv
      from public.meta_gasto_anuncio m
     where m.fecha between p_desde and p_hasta
     group by m.fecha
  ),
  om as (
    select o.created_at, o.fecha_revision, o.fecha_cobro, o.etapa, o.total_cobrado
      from public.ordenes o
      join public.campanas c on c.id = o.campana_id
     where c.plataforma = 'meta'
  ),
  l as (
    -- Leads: contactos nuevos de campañas Meta.
    select (cl.created_at at time zone 'America/Bogota')::date as dia, count(*)::integer as n
      from public.clientes cl
      join public.campanas c on c.id = cl.campana_id
     where c.plataforma = 'meta'
       and (cl.created_at at time zone 'America/Bogota')::date between p_desde and p_hasta
     group by 1
  ),
  r as (
    select (om.fecha_revision at time zone 'America/Bogota')::date as dia, count(*)::integer as n
      from om
     where om.fecha_revision is not null
       and om.etapa <> 'perdido'
       and (om.fecha_revision at time zone 'America/Bogota')::date between p_desde and p_hasta
     group by 1
  ),
  v as (
    select (om.fecha_cobro at time zone 'America/Bogota')::date as dia,
           count(*)::integer as n,
           sum(om.total_cobrado)::bigint as total
      from om
     where om.etapa = 'cobrado'
       and (om.fecha_cobro at time zone 'America/Bogota')::date between p_desde and p_hasta
     group by 1
  )
  select dias.dia,
         coalesce(meta.inv, 0),
         coalesce(meta.imp, 0),
         coalesce(meta.cli, 0),
         coalesce(meta.conv, 0),
         coalesce(l.n, 0),
         coalesce(r.n, 0),
         coalesce(v.n, 0),
         coalesce(v.total, 0)
    from dias
    left join meta on meta.dia = dias.dia
    left join l on l.dia = dias.dia
    left join r on r.dia = dias.dia
    left join v on v.dia = dias.dia
   order by dias.dia;
end;
$$;


create or replace function public.campanas_primer_dia()
returns date
language sql
stable
security invoker
set search_path = ''
as $$
  select case when private.es_admin() then least(
    (select min(m.fecha) from public.meta_gasto_anuncio m),
    (select min((cl.created_at at time zone 'America/Bogota')::date)
       from public.clientes cl join public.campanas c on c.id = cl.campana_id
      where c.plataforma = 'meta')
  ) end
$$;


-- =====================================================================
-- Crear la orden desde el chat: revisión agendada o reparación.
-- El contacto (lead) ya existe; la orden nace solo cuando se agenda.
-- =====================================================================
create or replace function public.crear_orden_desde_chat(
  p_conv uuid,
  p_tipo text,                       -- 'revision' o 'reparacion'
  p_tipo_equipo public.tipo_equipo,
  p_problema text,
  p_fecha timestamptz default null,
  p_tecnico_id uuid default null,
  p_barrio text default null,
  p_direccion text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente uuid;
  v_campana uuid;
  v_valor integer;
  v_orden uuid;
begin
  if not private.es_admin() then
    raise exception 'Solo un administrador puede crear órdenes' using errcode = '42501';
  end if;
  if p_tipo not in ('revision', 'reparacion') then
    raise exception 'Elige si es revisión o reparación' using errcode = '23514';
  end if;
  if coalesce(trim(p_problema), '') = '' then
    raise exception 'Describe el equipo o el problema' using errcode = '23514';
  end if;
  if p_tipo = 'revision' and p_fecha is null then
    raise exception 'Elige la fecha y hora de la revisión' using errcode = '23514';
  end if;

  v_cliente := private.wa_contacto_de_chat(p_conv);
  if v_cliente is null then
    raise exception 'Este chat no tiene número de teléfono: crea la orden desde Contactos' using errcode = '23514';
  end if;

  update public.clientes c set
    barrio = coalesce(nullif(trim(p_barrio), ''), c.barrio),
    direccion = coalesce(nullif(trim(p_direccion), ''), c.direccion)
  where c.id = v_cliente;

  select coalesce(c.campana_id, w.campana_id) into v_campana
  from public.clientes c, public.wa_conversaciones w
  where c.id = v_cliente and w.id = p_conv;

  select valor_revision_predeterminado into v_valor from public.configuracion_negocio where id = 1;

  insert into public.ordenes (cliente_id, campana_id, tipo_equipo, equipo_o_problema, etapa,
                              fecha_revision, tecnico_id, valor_revision, reparacion_aceptada, created_by)
  values (v_cliente, v_campana, p_tipo_equipo, trim(p_problema),
          case p_tipo when 'revision' then 'revision_agendada' else 'reparacion_aprobada' end::public.etapa_orden,
          p_fecha, p_tecnico_id, coalesce(v_valor, 30000), p_tipo = 'reparacion', auth.uid())
  returning id into v_orden;
  return v_orden;
end;
$$;

revoke execute on function public.crear_orden_desde_chat(uuid, text, public.tipo_equipo, text, timestamptz, uuid, text, text) from anon, public;
grant execute on function public.crear_orden_desde_chat(uuid, text, public.tipo_equipo, text, timestamptz, uuid, text, text) to authenticated;
