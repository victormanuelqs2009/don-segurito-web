-- ---------------------------------------------------------------------
-- Campañas de Meta: datos por día para las gráficas.
--
-- Una fila por día del rango (también los días sin datos, en cero):
--   inversion, impresiones, clics, conversaciones  -> de Meta (meta_gasto_anuncio)
--   leads        -> órdenes creadas ese día de campañas Meta de la app
--   revisiones   -> órdenes de campañas Meta con la revisión agendada ese día
--   ventas, ingresos -> órdenes de campañas Meta cobradas ese día
-- Las fechas de las órdenes se cuentan en hora de Colombia.
-- Solo lectura y solo administradores (igual que las demás de finanzas).
-- ---------------------------------------------------------------------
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
    select (om.created_at at time zone 'America/Bogota')::date as dia, count(*)::integer as n
      from om
     where (om.created_at at time zone 'America/Bogota')::date between p_desde and p_hasta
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

revoke all on function public.campanas_diario(date, date) from public, anon;
grant execute on function public.campanas_diario(date, date) to authenticated;

-- Primer día con datos (para el filtro "Todo").
create or replace function public.campanas_primer_dia()
returns date
language sql
stable
security invoker
set search_path = ''
as $$
  select case when private.es_admin() then least(
    (select min(m.fecha) from public.meta_gasto_anuncio m),
    (select min((o.created_at at time zone 'America/Bogota')::date)
       from public.ordenes o join public.campanas c on c.id = o.campana_id
      where c.plataforma = 'meta')
  ) end
$$;

revoke all on function public.campanas_primer_dia() from public, anon;
grant execute on function public.campanas_primer_dia() to authenticated;
