-- =====================================================================
-- Don Segurito CRM · Migración 8 (Fase 4): finanzas y ROAS
-- Todas las fechas se cuentan en hora de Bogotá. Solo administradores.
--
-- Definiciones:
--   ingresos          = Σ total_cobrado de órdenes cobradas en el rango (fecha_cobro)
--   costo_repuestos   = Σ costo_repuestos de esas órdenes
--   comisiones        = Σ comision_tecnico (congelada al cobrar) de esas órdenes
--   utilidad_ordenes  = ingresos − costo_repuestos − comisiones
--   pauta             = Σ gastos categoría "pauta" en el rango
--   otros_gastos      = Σ gastos de las demás categorías
--   utilidad_neta     = utilidad_ordenes − pauta − otros_gastos
--   leads             = órdenes creadas en el rango (cada consulta que entra)
-- =====================================================================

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
    (select count(*)::integer from public.ordenes o
      where (o.created_at at time zone 'America/Bogota')::date between p_desde and p_hasta)
  from c, g;
end;
$$;

-- Una fila por campaña (y una "Sin campaña" con campana_id nulo).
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
  pauta bigint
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
    select o.campana_id as cid, count(*)::integer as n
    from public.ordenes o
    where (o.created_at at time zone 'America/Bogota')::date between p_desde and p_hasta
    group by o.campana_id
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
  )
  select b.cid, b.cnombre, b.cplat, b.cact,
         coalesce(l.n, 0), coalesce(v.n, 0), coalesce(v.ing, 0), coalesce(v.util, 0), coalesce(p.total, 0)
  from base b
  left join l on l.cid is not distinct from b.cid
  left join v on v.cid is not distinct from b.cid
  left join p on p.cid is not distinct from b.cid
  where b.cact or coalesce(l.n, 0) + coalesce(v.n, 0) + coalesce(p.total, 0) > 0
  order by coalesce(v.ing, 0) desc, b.cnombre;
end;
$$;

revoke execute on function public.resumen_financiero(date, date) from anon, public;
revoke execute on function public.finanzas_por_campana(date, date) from anon, public;
grant execute on function public.resumen_financiero(date, date) to authenticated;
grant execute on function public.finanzas_por_campana(date, date) to authenticated;
