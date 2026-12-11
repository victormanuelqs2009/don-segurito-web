-- =====================================================================
-- Las campañas nuevas de Meta se crean y se vinculan solas en la app.
-- Antes solo se vinculaban si ya existía una campaña con el mismo nombre.
-- =====================================================================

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
  v_nuevas integer;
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
       and not exists (select 1 from public.campanas c where c.meta_campaign_id = m.campaign_id)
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

  -- Recordar en la campaña de la app de qué campaña de Meta viene (así, si el
  -- admin la desvincula a propósito, no se vuelve a vincular sola).
  update public.campanas c
     set meta_campaign_id = v.meta_id
    from public.campana_meta v
   where v.nivel = 'campaign' and v.campana_id = c.id and c.meta_campaign_id is null
     and not exists (select 1 from public.campanas c2 where c2.meta_campaign_id = v.meta_id);

  -- Campañas de Meta que siguen sin vínculo y que nunca se han creado en la
  -- app: se crean y se vinculan solas. (Si el admin desvinculó a propósito
  -- una campaña ya creada, se respeta.)
  with nuevas as (
    select distinct on (m.campaign_id) m.campaign_id, coalesce(m.campaign_nombre, 'Campaña de Meta ' || m.campaign_id) as nombre
      from public.meta_gasto_anuncio m
     where not exists (select 1 from public.campana_meta v where v.nivel = 'campaign' and v.meta_id = m.campaign_id)
       and not exists (select 1 from public.campana_meta v where v.nivel = 'adset' and v.meta_id = m.adset_id)
       and not exists (select 1 from public.campana_meta v where v.nivel = 'ad' and v.meta_id = m.ad_id)
       and not exists (select 1 from public.campanas c where c.meta_campaign_id = m.campaign_id)
     order by m.campaign_id, m.fecha desc
  ), creadas as (
    insert into public.campanas (nombre, plataforma, meta_campaign_id, activa)
    select n.nombre, 'meta', n.campaign_id, true from nuevas n
    returning id, meta_campaign_id
  ), enlazadas as (
    insert into public.campana_meta (nivel, meta_id, campana_id)
    select 'campaign', c.meta_campaign_id, c.id from creadas c
    on conflict do nothing
    returning 1
  )
  select count(*) into v_nuevas from enlazadas;

  perform private.recalcular_gastos_meta(p_desde, p_hasta);

  insert into public.sincronizaciones_meta (origen, ok, desde, hasta, filas, campanas_nuevas)
  values (case when p_origen = 'automatica' then 'automatica' else 'manual' end, true, p_desde, p_hasta, v_filas, v_nuevas);

  return query select v_filas, v_nuevas;
end;
$$;

