-- =====================================================================
-- WhatsApp en el CRM (con Kapso, coexistencia con la app del celular).
--
-- 1. wa_conversaciones: un chat por cliente (por número, o por su usuario de
--    WhatsApp cuando el cliente usa nombre de usuario y no se ve el número). Se une solo con el
--    cliente que tenga ese teléfono, y con la campaña de la app si el chat
--    llegó por un anuncio de Meta vinculado (o si el primer mensaje coincide
--    con el mensaje prellenado de una campaña; eso lo detecta la app).
-- 2. wa_mensajes: cada mensaje que llega o sale, sin repetir (wamid único).
-- 3. wa_registrar_mensaje(): la usa el webhook (llave secreta) y la app al
--    enviar (admin). Crea/actualiza el chat y guarda el mensaje.
-- Solo el administrador puede ver los chats.
-- =====================================================================

create table public.wa_conversaciones (
  id uuid primary key default gen_random_uuid(),
  telefono text unique check (telefono ~ '^[0-9]{7,15}$'),
  wa_usuario_id text unique,
  usuario text,
  nombre text,
  cliente_id uuid references public.clientes (id) on delete set null,
  campana_id uuid references public.campanas (id) on delete set null,
  anuncio_id text,
  anuncio_titulo text,
  ultimo_texto text,
  ultimo_at timestamptz,
  ultimo_entrante_at timestamptz,
  no_leidos integer not null default 0 check (no_leidos >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wa_conversacion_identificada check (telefono is not null or wa_usuario_id is not null)
);

create index wa_conversaciones_ultimo_idx on public.wa_conversaciones (ultimo_at desc nulls last);
create index wa_conversaciones_cliente_idx on public.wa_conversaciones (cliente_id);
create index wa_conversaciones_campana_idx on public.wa_conversaciones (campana_id);

create table public.wa_mensajes (
  id uuid primary key default gen_random_uuid(),
  conversacion_id uuid not null references public.wa_conversaciones (id) on delete cascade,
  wamid text not null unique,
  direccion text not null check (direccion in ('entrante', 'saliente')),
  tipo text not null default 'text',
  texto text,
  media_url text,
  estado text not null default 'recibido'
    check (estado in ('recibido', 'pendiente', 'enviado', 'entregado', 'leido', 'fallido')),
  error text,
  origen text,
  enviado_por uuid references public.profiles (id) on delete set null,
  enviado_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index wa_mensajes_conversacion_idx on public.wa_mensajes (conversacion_id, enviado_at desc);

create trigger wa_conversaciones_updated_at
  before update on public.wa_conversaciones
  for each row execute function private.tg_updated_at();

-- ---------------------------------------------------------------------
-- Seguridad: solo el admin lee; el admin solo puede marcar como leído.
-- Escribir mensajes se hace por wa_registrar_mensaje().
-- ---------------------------------------------------------------------
alter table public.wa_conversaciones enable row level security;
alter table public.wa_mensajes enable row level security;

create policy "wa_conversaciones: admin ve" on public.wa_conversaciones
  for select to authenticated using ((select private.es_admin()));
create policy "wa_conversaciones: admin actualiza" on public.wa_conversaciones
  for update to authenticated using ((select private.es_admin())) with check ((select private.es_admin()));
create policy "wa_mensajes: admin ve" on public.wa_mensajes
  for select to authenticated using ((select private.es_admin()));

revoke all on public.wa_conversaciones, public.wa_mensajes from anon, authenticated;
grant select on public.wa_conversaciones, public.wa_mensajes to authenticated;
grant update (no_leidos, nombre, campana_id) on public.wa_conversaciones to authenticated;

-- ---------------------------------------------------------------------
-- Campaña de la app para un anuncio de Meta (gana el vínculo más específico).
-- ---------------------------------------------------------------------
create or replace function private.campana_de_anuncio(p_ad_id text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cm.campana_id
  from public.campana_meta cm
  where (cm.nivel = 'ad' and cm.meta_id = p_ad_id)
     or (cm.nivel = 'adset' and cm.meta_id in (select g.adset_id from public.meta_gasto_anuncio g where g.ad_id = p_ad_id))
     or (cm.nivel = 'campaign' and cm.meta_id in (select g.campaign_id from public.meta_gasto_anuncio g where g.ad_id = p_ad_id))
  order by case cm.nivel when 'ad' then 1 when 'adset' then 2 else 3 end
  limit 1;
$$;

-- ---------------------------------------------------------------------
-- Guardar un mensaje (nuevo o actualización de estado) y su chat.
-- ---------------------------------------------------------------------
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
  p_usuario text default null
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
    values (v_tel, p_usuario_id, nullif(trim(p_usuario), ''), nullif(trim(p_nombre), ''))
    returning id into v_conv;
  else
    update public.wa_conversaciones c set
      telefono = coalesce(c.telefono, case when not exists (select 1 from public.wa_conversaciones o where o.telefono = v_tel) then v_tel end),
      wa_usuario_id = coalesce(c.wa_usuario_id, case when not exists (select 1 from public.wa_conversaciones o where o.wa_usuario_id = p_usuario_id) then p_usuario_id end),
      usuario = coalesce(nullif(trim(p_usuario), ''), c.usuario),
      nombre = coalesce(nullif(trim(p_nombre), ''), c.nombre)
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
    campana_id = coalesce(c.campana_id, v_campana, p_campana_id)
  where c.id = v_conv;

  insert into public.wa_mensajes (conversacion_id, wamid, direccion, tipo, texto, media_url, estado, error, origen, enviado_por, enviado_at)
  values (v_conv, p_wamid, p_direccion, coalesce(p_tipo, 'text'), p_texto, p_media_url, v_estado, p_error, p_origen, p_enviado_por, coalesce(p_enviado_at, now()))
  on conflict (wamid) do update set
    texto = coalesce(excluded.texto, public.wa_mensajes.texto),
    media_url = coalesce(excluded.media_url, public.wa_mensajes.media_url),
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
      no_leidos = case when p_direccion = 'entrante' then c.no_leidos + 1 else 0 end
    where c.id = v_conv;
  end if;

  return v_conv;
end;
$$;

revoke execute on function public.wa_registrar_mensaje(text, text, text, timestamptz, text, text, text, text, text, text, text, text, text, uuid, uuid, text, text) from anon, public;
grant execute on function public.wa_registrar_mensaje(text, text, text, timestamptz, text, text, text, text, text, text, text, text, text, uuid, uuid, text, text) to authenticated, service_role;
revoke execute on function private.campana_de_anuncio(text) from anon, public;

-- Cuando se crea un cliente (o cambia su teléfono), se une con su chat.
create or replace function private.tg_clientes_unir_whatsapp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.wa_conversaciones set cliente_id = new.id
  where telefono = new.telefono_whatsapp and (cliente_id is null or cliente_id <> new.id);
  return new;
end;
$$;

create trigger clientes_unir_whatsapp
  after insert or update of telefono_whatsapp on public.clientes
  for each row execute function private.tg_clientes_unir_whatsapp();

-- Avisos en vivo (Supabase Realtime) para la bandeja.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.wa_conversaciones, public.wa_mensajes;
  end if;
end $$;
