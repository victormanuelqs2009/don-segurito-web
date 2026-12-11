-- =====================================================================
-- Meta Ads por anuncio + vínculos con las campañas de la app.
--
-- 1. La sincronización guarda el gasto diario POR ANUNCIO (con su conjunto
--    y campaña) en meta_gasto_anuncio.
-- 2. El admin vincula una campaña, un conjunto o un anuncio de Meta con una
--    campaña de la app (campana_meta). Gana el vínculo más específico:
--    anuncio > conjunto > campaña.
-- 3. recalcular_gastos_meta() reconstruye los gastos de pauta automáticos
--    (gastos.origen = 'meta_api') a partir de lo anterior: un gasto por día y
--    campaña de la app; lo que no está vinculado queda sin campaña.
--    Así Finanzas y el ROAS siguen funcionando igual.
-- =====================================================================

create table public.meta_gasto_anuncio (
  fecha date not null,
  ad_id text not null,
  ad_nombre text,
  adset_id text not null,
  adset_nombre text,
  campaign_id text not null,
  campaign_nombre text,
  valor integer not null check (valor >= 0),
  updated_at timestamptz not null default now(),
  primary key (fecha, ad_id)
);

create index meta_gasto_anuncio_campaign_idx on public.meta_gasto_anuncio (campaign_id);
create index meta_gasto_anuncio_adset_idx on public.meta_gasto_anuncio (adset_id);

create type public.nivel_meta as enum ('campaign', 'adset', 'ad');

create table public.campana_meta (
  nivel public.nivel_meta not null,
  meta_id text not null,
  campana_id uuid not null references public.campanas (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (nivel, meta_id)
);

create index campana_meta_campana_idx on public.campana_meta (campana_id);

alter table public.meta_gasto_anuncio enable row level security;
alter table public.campana_meta enable row level security;

create policy "meta_gasto_anuncio: admin ve" on public.meta_gasto_anuncio
  for select to authenticated using ((select private.es_admin()));
create policy "campana_meta: admin ve" on public.campana_meta
  for select to authenticated using ((select private.es_admin()));

revoke all on public.meta_gasto_anuncio, public.campana_meta from anon, authenticated;
grant select on public.meta_gasto_anuncio, public.campana_meta to authenticated;

-- Los vínculos que ya existían (campañas creadas por la primera sincronización).
insert into public.campana_meta (nivel, meta_id, campana_id)
select 'campaign', c.meta_campaign_id, c.id from public.campanas c where c.meta_campaign_id is not null
on conflict do nothing;

-- El gasto ya sincronizado (por campaña) pasa a la tabla nueva como si cada
-- campaña fuera un solo anuncio. La próxima sincronización lo reemplaza con
-- el detalle real por anuncio.
insert into public.meta_gasto_anuncio (fecha, ad_id, ad_nombre, adset_id, adset_nombre, campaign_id, campaign_nombre, valor)
select g.fecha, split_part(g.external_id, ':', 1), c.nombre, split_part(g.external_id, ':', 1), c.nombre,
       split_part(g.external_id, ':', 1), c.nombre, g.valor
  from public.gastos g
  left join public.campanas c on c.id = g.campana_id
 where g.origen = 'meta_api' and g.external_id like '%:%'
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Campaña de la app que le corresponde a cada anuncio (o null).
-- ---------------------------------------------------------------------
create or replace function private.campana_de_anuncio(p_ad text, p_adset text, p_campaign text)
returns uuid
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select v.campana_id from public.campana_meta v where v.nivel = 'ad' and v.meta_id = p_ad),
    (select v.campana_id from public.campana_meta v where v.nivel = 'adset' and v.meta_id = p_adset),
    (select v.campana_id from public.campana_meta v where v.nivel = 'campaign' and v.meta_id = p_campaign)
  )
$$;

-- ---------------------------------------------------------------------
-- Reconstruye los gastos automáticos de Meta entre dos fechas.
-- ---------------------------------------------------------------------
create or replace function private.recalcular_gastos_meta(p_desde date, p_hasta date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_desde is null or p_hasta is null then return; end if;

  delete from public.gastos g where g.origen = 'meta_api' and g.fecha between p_desde and p_hasta;

  insert into public.gastos (fecha, categoria, valor, campana_id, nota, origen, external_id, created_by)
  select x.fecha, 'pauta', sum(x.valor)::integer, x.cid,
         case when x.cid is null then 'Meta: sin vincular' end,
         'meta_api',
         'meta:' || x.fecha || ':' || coalesce(x.cid::text, 'sin-vincular'),
         null
    from (
      select m.fecha, m.valor, private.campana_de_anuncio(m.ad_id, m.adset_id, m.campaign_id) as cid
        from public.meta_gasto_anuncio m
       where m.fecha between p_desde and p_hasta and m.valor > 0
    ) x
   group by x.fecha, x.cid;
end;
$$;

-- ---------------------------------------------------------------------
-- registrar_gasto_meta (nueva versión, por anuncio)
--   p_filas: [{ campaign_id, campaign_name, adset_id, adset_name, ad_id, ad_name, fecha, valor }]
--   Si una campaña de Meta no tiene ningún vínculo y hay una campaña de la
--   app con el mismo nombre, se vinculan solas. Ya NO crea campañas nuevas.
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
         round((f ->> 'valor')::numeric)::integer as valor
    from jsonb_array_elements(p_filas) f;

  if exists (select 1 from pg_temp._filas where fecha is null or ad_id is null or campaign_id is null or valor is null or valor < 0) then
    raise exception 'Hay filas inválidas en los datos de Meta';
  end if;

  -- Lo que Meta devuelve para el rango reemplaza lo que había (si un día
  -- quedó en cero, Meta ya no lo manda).
  delete from public.meta_gasto_anuncio m where m.fecha between p_desde and p_hasta;
  insert into public.meta_gasto_anuncio (fecha, ad_id, ad_nombre, adset_id, adset_nombre, campaign_id, campaign_nombre, valor)
  select fecha, ad_id, max(ad_nombre), max(adset_id), max(adset_nombre), max(campaign_id), max(campaign_nombre), sum(valor)
    from pg_temp._filas
   where fecha between p_desde and p_hasta
   group by fecha, ad_id
  having sum(valor) > 0;
  get diagnostics v_filas = row_count;

  -- Vínculo automático por nombre igual, solo para campañas de Meta sin ningún vínculo.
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

-- ---------------------------------------------------------------------
-- vincular_meta: el admin vincula (o desvincula, con p_campana_id null) una
-- campaña, conjunto o anuncio de Meta con una campaña de la app.
-- ---------------------------------------------------------------------
create or replace function public.vincular_meta(p_nivel public.nivel_meta, p_meta_id text, p_campana_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_desde date;
  v_hasta date;
begin
  if not private.es_admin() then
    raise exception 'Solo un administrador puede vincular campañas' using errcode = '42501';
  end if;
  if coalesce(trim(p_meta_id), '') = '' then
    raise exception 'Falta el id de Meta';
  end if;

  if p_campana_id is null then
    delete from public.campana_meta v where v.nivel = p_nivel and v.meta_id = p_meta_id;
  else
    if not exists (select 1 from public.campanas c where c.id = p_campana_id) then
      raise exception 'La campaña no existe';
    end if;
    insert into public.campana_meta (nivel, meta_id, campana_id)
    values (p_nivel, p_meta_id, p_campana_id)
    on conflict (nivel, meta_id) do update set campana_id = excluded.campana_id, created_at = now();
  end if;

  select min(m.fecha), max(m.fecha) into v_desde, v_hasta from public.meta_gasto_anuncio m;
  perform private.recalcular_gastos_meta(v_desde, v_hasta);
end;
$$;

-- ---------------------------------------------------------------------
-- meta_por_nivel: inversión de Meta agrupada por campaña, conjunto o anuncio,
-- con su vínculo directo y el que hereda de arriba.
-- ---------------------------------------------------------------------
create or replace function public.meta_por_nivel(p_desde date, p_hasta date, p_nivel public.nivel_meta)
returns table (
  meta_id text,
  nombre text,
  campana_meta_nombre text,
  conjunto_nombre text,
  inversion bigint,
  dias integer,
  campana_id uuid,
  campana_heredada_id uuid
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
           count(distinct m.fecha)::integer as xdias
      from m
     group by m.clave
  )
  select a.clave,
         a.xnombre,
         case when p_nivel = 'campaign' then null else a.xcampana end,
         case when p_nivel = 'ad' then a.xconjunto else null end,
         a.xinv,
         a.xdias,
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

revoke all on function public.vincular_meta(public.nivel_meta, text, uuid) from public, anon;
revoke all on function public.meta_por_nivel(date, date, public.nivel_meta) from public, anon;
grant execute on function public.vincular_meta(public.nivel_meta, text, uuid) to authenticated;
grant execute on function public.meta_por_nivel(date, date, public.nivel_meta) to authenticated;
grant execute on function private.campana_de_anuncio(text, text, text) to authenticated, service_role;
