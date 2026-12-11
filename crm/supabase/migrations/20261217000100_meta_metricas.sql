-- =====================================================================
-- Métricas de Meta: conversaciones (WhatsApp/Messenger) iniciadas, clics,
-- impresiones y alcance. Se guardan junto al gasto diario de cada anuncio.
-- El alcance no se puede sumar día a día (son personas únicas), así que se
-- guarda aparte, por mes, para cada campaña, conjunto y anuncio.
-- =====================================================================

alter table public.meta_gasto_anuncio
  add column impresiones integer not null default 0,
  add column clics integer not null default 0,
  add column conversaciones integer not null default 0;

create table public.meta_alcance (
  mes text not null check (mes ~ '^\d{4}-\d{2}$'),
  nivel public.nivel_meta not null,
  meta_id text not null,
  alcance integer not null check (alcance >= 0),
  updated_at timestamptz not null default now(),
  primary key (mes, nivel, meta_id)
);

alter table public.meta_alcance enable row level security;
create policy "meta_alcance: admin ve" on public.meta_alcance
  for select to authenticated using ((select private.es_admin()));
revoke all on public.meta_alcance from anon, authenticated;
grant select on public.meta_alcance to authenticated;

-- ---------------------------------------------------------------------
-- registrar_gasto_meta: ahora también guarda impresiones, clics y
-- conversaciones. Se guardan las filas con gasto o con actividad.
-- ---------------------------------------------------------------------
create or replace function public.registrar_gasto_meta(
  p_filas jsonb,
  p_desde date,
  p_hasta date,
  p_origen text default 'manual'
)
returns table (filas integer, campanas_nuevas integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_filas integer;
  v_vinculadas integer;
begin
  if not (private.es_admin() or private.es_servidor()) then
    raise exception 'Solo un administrador puede sincronizar Meta Ads' using errcode = '42501';
  end if;
  if jsonb_typeof(p_filas) is distinct from 'array' then
    raise exception 'Formato de datos inválido';
  end if;
  if p_desde is null or p_hasta is null or p_desde > p_hasta then
    raise exception 'Rango de fechas inválido';
  end if;

  drop table if exists pg_temp._filas;
  create temp table _filas on commit drop as
  select (f ->> 'fecha')::date as fecha,
         coalesce(nullif(trim(f ->> 'ad_id'), ''), nullif(trim(f ->> 'campaign_id'), '')) as ad_id,
         coalesce(nullif(trim(f ->> 'ad_name'), ''), f ->> 'campaign_name') as ad_nombre,
         coalesce(nullif(trim(f ->> 'adset_id'), ''), nullif(trim(f ->> 'campaign_id'), '')) as adset_id,
         coalesce(nullif(trim(f ->> 'adset_name'), ''), f ->> 'campaign_name') as adset_nombre,
         nullif(trim(f ->> 'campaign_id'), '') as campaign_id,
         nullif(trim(f ->> 'campaign_name'), '') as campaign_nombre,
         round((f ->> 'valor')::numeric)::integer as valor,
         coalesce(round((f ->> 'impresiones')::numeric)::integer, 0) as impresiones,
         coalesce(round((f ->> 'clics')::numeric)::integer, 0) as clics,
         coalesce(round((f ->> 'conversaciones')::numeric)::integer, 0) as conversaciones
    from jsonb_array_elements(p_filas) f;

  if exists (select 1 from pg_temp._filas
              where fecha is null or ad_id is null or campaign_id is null or valor is null or valor < 0
                 or impresiones < 0 or clics < 0 or conversaciones < 0) then
    raise exception 'Hay filas inválidas en los datos de Meta';
  end if;

  delete from public.meta_gasto_anuncio m where m.fecha between p_desde and p_hasta;
  insert into public.meta_gasto_anuncio
    (fecha, ad_id, ad_nombre, adset_id, adset_nombre, campaign_id, campaign_nombre, valor, impresiones, clics, conversaciones)
  select fecha, ad_id, max(ad_nombre), max(adset_id), max(adset_nombre), max(campaign_id), max(campaign_nombre),
         sum(valor), sum(impresiones), sum(clics), sum(conversaciones)
    from pg_temp._filas
   where fecha between p_desde and p_hasta
   group by fecha, ad_id
  having sum(valor) > 0 or sum(impresiones) > 0 or sum(conversaciones) > 0;
  get diagnostics v_filas = row_count;

  with sin_vinculo as (
    select distinct m.campaign_id, m.campaign_nombre
      from public.meta_gasto_anuncio m
     where not exists (select 1 from public.campana_meta v where v.nivel = 'campaign' and v.meta_id = m.campaign_id)
       and not exists (select 1 from public.campana_meta v where v.nivel = 'adset' and v.meta_id = m.adset_id)
       and not exists (select 1 from public.campana_meta v where v.nivel = 'ad' and v.meta_id = m.ad_id)
  ), ins as (
    insert into public.campana_meta (nivel, meta_id, campana_id)
    select distinct on (s.campaign_id) 'campaign', s.campaign_id, c.id
      from sin_vinculo s
      join public.campanas c on lower(trim(c.nombre)) = lower(trim(s.campaign_nombre))
     order by s.campaign_id, c.activa desc, c.created_at
    on conflict do nothing
    returning 1
  )
  select count(*) into v_vinculadas from ins;

  perform private.recalcular_gastos_meta(p_desde, p_hasta);

  insert into public.sincronizaciones_meta (origen, ok, desde, hasta, filas, campanas_nuevas)
  values (case when p_origen = 'automatica' then 'automatica' else 'manual' end, true, p_desde, p_hasta, v_filas, 0);

  return query select v_filas, 0;
end;
$$;

-- Alcance por mes: [{ mes: 'AAAA-MM', nivel: 'campaign'|'adset'|'ad', meta_id, alcance }]
-- Reemplaza el alcance de los meses que vienen en los datos.
create or replace function public.registrar_alcance_meta(p_filas jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v integer;
begin
  if not (private.es_admin() or private.es_servidor()) then
    raise exception 'Solo un administrador puede sincronizar Meta Ads' using errcode = '42501';
  end if;
  if jsonb_typeof(p_filas) is distinct from 'array' then
    raise exception 'Formato de datos inválido';
  end if;

  delete from public.meta_alcance a
   where a.mes in (select distinct f ->> 'mes' from jsonb_array_elements(p_filas) f);

  insert into public.meta_alcance (mes, nivel, meta_id, alcance)
  select f ->> 'mes', (f ->> 'nivel')::public.nivel_meta, f ->> 'meta_id', max(round((f ->> 'alcance')::numeric)::integer)
    from jsonb_array_elements(p_filas) f
   where coalesce(f ->> 'meta_id', '') <> ''
   group by 1, 2, 3;
  get diagnostics v = row_count;
  return v;
end;
$$;

revoke all on function public.registrar_alcance_meta(jsonb) from public, anon;
grant execute on function public.registrar_alcance_meta(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- meta_por_nivel con métricas. El alcance solo se muestra cuando el rango
-- es un mes completo (no se puede sumar entre meses).
-- ---------------------------------------------------------------------
drop function public.meta_por_nivel(date, date, public.nivel_meta);

create function public.meta_por_nivel(p_desde date, p_hasta date, p_nivel public.nivel_meta)
returns table (
  meta_id text,
  nombre text,
  campana_meta_nombre text,
  conjunto_nombre text,
  inversion bigint,
  dias integer,
  impresiones bigint,
  clics bigint,
  conversaciones bigint,
  alcance integer,
  campana_id uuid,
  campana_heredada_id uuid
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_mes text := case
    when p_desde = date_trunc('month', p_desde)::date
     and p_hasta = (date_trunc('month', p_desde) + interval '1 month - 1 day')::date
    then to_char(p_desde, 'YYYY-MM') end;
begin
  if not private.es_admin() then
    raise exception 'Solo un administrador puede ver las finanzas' using errcode = '42501';
  end if;

  return query
  with m as (
    select g.*,
           case p_nivel when 'campaign' then g.campaign_id when 'adset' then g.adset_id else g.ad_id end as clave
      from public.meta_gasto_anuncio g
     where g.fecha between p_desde and p_hasta
  ), agrupado as (
    select m.clave,
           max(case p_nivel when 'campaign' then m.campaign_nombre when 'adset' then m.adset_nombre else m.ad_nombre end) as xnombre,
           max(m.campaign_nombre) as xcampana,
           max(m.adset_nombre) as xconjunto,
           max(m.campaign_id) as xcampaign_id,
           max(m.adset_id) as xadset_id,
           sum(m.valor)::bigint as xinv,
           count(distinct m.fecha) filter (where m.valor > 0)::integer as xdias,
           sum(m.impresiones)::bigint as ximp,
           sum(m.clics)::bigint as xclics,
           sum(m.conversaciones)::bigint as xconv
      from m
     group by m.clave
  )
  select a.clave,
         a.xnombre,
         case when p_nivel = 'campaign' then null else a.xcampana end,
         case when p_nivel = 'ad' then a.xconjunto else null end,
         a.xinv,
         a.xdias,
         a.ximp,
         a.xclics,
         a.xconv,
         (select al.alcance from public.meta_alcance al where al.mes = v_mes and al.nivel = p_nivel and al.meta_id = a.clave),
         (select v.campana_id from public.campana_meta v where v.nivel = p_nivel and v.meta_id = a.clave),
         case p_nivel
           when 'campaign' then null
           when 'adset' then (select v.campana_id from public.campana_meta v where v.nivel = 'campaign' and v.meta_id = a.xcampaign_id)
           else coalesce(
             (select v.campana_id from public.campana_meta v where v.nivel = 'adset' and v.meta_id = a.xadset_id),
             (select v.campana_id from public.campana_meta v where v.nivel = 'campaign' and v.meta_id = a.xcampaign_id))
         end
    from agrupado a
   order by a.xinv desc;
end;
$$;

revoke all on function public.meta_por_nivel(date, date, public.nivel_meta) from public, anon;
grant execute on function public.meta_por_nivel(date, date, public.nivel_meta) to authenticated;

-- ---------------------------------------------------------------------
-- finanzas_por_campana: agrega las conversaciones de Meta que llegan a
-- cada campaña de la app (según los vínculos).
-- ---------------------------------------------------------------------
drop function public.finanzas_por_campana(date, date);

create function public.finanzas_por_campana(p_desde date, p_hasta date)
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

revoke all on function public.finanzas_por_campana(date, date) from public, anon;
grant execute on function public.finanzas_por_campana(date, date) to authenticated;
