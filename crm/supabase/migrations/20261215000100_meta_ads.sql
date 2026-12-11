-- =====================================================================
-- Fase 5: gasto de Meta Ads automático.
--
-- La app (en Vercel) le pide a Meta el gasto diario por campaña y lo
-- guarda con registrar_gasto_meta(). Cada día de cada campaña es UN gasto
-- (origen = 'meta_api', external_id = '<id campaña>:<fecha>'), así que
-- sincronizar varias veces el mismo día solo actualiza el valor.
-- =====================================================================

-- Historial de sincronizaciones (para ver si funcionó y cuándo).
create table public.sincronizaciones_meta (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  origen text not null check (origen in ('automatica', 'manual')),
  ok boolean not null,
  desde date,
  hasta date,
  filas integer not null default 0,
  campanas_nuevas integer not null default 0,
  mensaje text
);

create index sincronizaciones_meta_fecha_idx on public.sincronizaciones_meta (created_at desc);

alter table public.sincronizaciones_meta enable row level security;

create policy "sincronizaciones_meta: admin ve" on public.sincronizaciones_meta
  for select to authenticated
  using ((select private.es_admin()));

revoke all on public.sincronizaciones_meta from anon, authenticated;
grant select on public.sincronizaciones_meta to authenticated;

-- ¿La petición viene del servidor con la llave secreta (service_role)?
create or replace function private.es_servidor()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role'
$$;

-- ---------------------------------------------------------------------
-- registrar_gasto_meta
--   p_filas: [{ "campaign_id": "...", "campaign_name": "...", "fecha": "AAAA-MM-DD", "valor": 12345 }, ...]
--   Busca la campaña por meta_campaign_id; si no hay, por nombre igual
--   (sin importar mayúsculas) entre campañas sin id de Meta y la enlaza;
--   si tampoco, crea la campaña. Luego guarda o actualiza el gasto del día.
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
  f jsonb;
  v_campana uuid;
  v_id text;
  v_nombre text;
  v_fecha date;
  v_valor integer;
  v_filas integer := 0;
  v_nuevas integer := 0;
begin
  if not (private.es_admin() or private.es_servidor()) then
    raise exception 'Solo un administrador puede sincronizar Meta Ads' using errcode = '42501';
  end if;
  if jsonb_typeof(p_filas) is distinct from 'array' then
    raise exception 'Formato de datos inválido';
  end if;

  for f in select * from jsonb_array_elements(p_filas) loop
    v_id := nullif(trim(f ->> 'campaign_id'), '');
    v_nombre := coalesce(nullif(trim(f ->> 'campaign_name'), ''), 'Campaña de Meta ' || v_id);
    v_fecha := (f ->> 'fecha')::date;
    v_valor := round((f ->> 'valor')::numeric)::integer;
    if v_id is null or v_fecha is null or v_valor is null or v_valor < 0 then
      raise exception 'Fila inválida: %', f;
    end if;

    select c.id into v_campana from public.campanas c where c.meta_campaign_id = v_id;

    if v_campana is null then
      update public.campanas c
         set meta_campaign_id = v_id
       where c.id = (
         select c2.id from public.campanas c2
          where c2.meta_campaign_id is null and lower(trim(c2.nombre)) = lower(v_nombre)
          order by c2.activa desc, c2.created_at
          limit 1)
      returning c.id into v_campana;
    end if;

    if v_campana is null then
      insert into public.campanas (nombre, plataforma, meta_campaign_id, activa)
      values (v_nombre, 'meta', v_id, true)
      returning id into v_campana;
      v_nuevas := v_nuevas + 1;
    end if;

    if v_valor = 0 then
      delete from public.gastos g where g.origen = 'meta_api' and g.external_id = v_id || ':' || v_fecha;
    else
      insert into public.gastos (fecha, categoria, valor, campana_id, nota, origen, external_id, created_by)
      values (v_fecha, 'pauta', v_valor, v_campana, null, 'meta_api', v_id || ':' || v_fecha, null)
      on conflict on constraint gasto_externo_unico do update
        set valor = excluded.valor,
            campana_id = excluded.campana_id,
            fecha = excluded.fecha;
      v_filas := v_filas + 1;
    end if;
  end loop;

  insert into public.sincronizaciones_meta (origen, ok, desde, hasta, filas, campanas_nuevas)
  values (case when p_origen = 'automatica' then 'automatica' else 'manual' end, true, p_desde, p_hasta, v_filas, v_nuevas);

  return query select v_filas, v_nuevas;
end;
$$;

-- Deja constancia de una sincronización que falló (ej. token vencido).
create or replace function public.registrar_error_meta(p_mensaje text, p_origen text default 'manual')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (private.es_admin() or private.es_servidor()) then
    raise exception 'Solo un administrador puede sincronizar Meta Ads' using errcode = '42501';
  end if;
  insert into public.sincronizaciones_meta (origen, ok, mensaje)
  values (case when p_origen = 'automatica' then 'automatica' else 'manual' end, false, left(p_mensaje, 500));
end;
$$;

revoke all on function public.registrar_gasto_meta(jsonb, date, date, text) from public, anon;
revoke all on function public.registrar_error_meta(text, text) from public, anon;
grant execute on function public.registrar_gasto_meta(jsonb, date, date, text) to authenticated, service_role;
grant execute on function public.registrar_error_meta(text, text) to authenticated, service_role;
grant execute on function private.es_servidor() to authenticated, service_role;
