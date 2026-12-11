-- =====================================================================
-- Don Segurito CRM · Migración 1: esquema base (tipos y tablas)
-- Dinero: siempre en pesos colombianos (COP) como enteros, sin decimales.
-- Fechas con hora: timestamptz (se muestran en America/Bogota en la app).
-- =====================================================================

create extension if not exists pgcrypto;

-- Esquema privado para funciones auxiliares (no se expone por la API).
create schema if not exists private;

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.rol_usuario as enum ('admin', 'tecnico');

create type public.tipo_comision as enum ('porcentaje_mano_obra', 'valor_fijo');

create type public.plataforma_campana as enum ('meta', 'referido', 'organico', 'otro');

create type public.tipo_equipo as enum ('lavadora', 'nevera', 'otro');

create type public.etapa_orden as enum (
  'lead_nuevo',
  'revision_agendada',
  'revisado',
  'cotizado',
  'reparacion_aprobada',
  'terminado',
  'cobrado',
  'perdido'
);

create type public.metodo_pago as enum ('efectivo', 'nequi', 'daviplata', 'transferencia', 'otro');

create type public.categoria_gasto as enum ('pauta', 'transporte', 'herramientas', 'otros');

create type public.origen_gasto as enum ('manual', 'meta_api');

-- ---------------------------------------------------------------------
-- Configuración del negocio (una sola fila). Se usa en el comprobante.
-- ---------------------------------------------------------------------
create table public.configuracion_negocio (
  id smallint primary key default 1 check (id = 1),
  nombre text not null default 'Don Segurito',
  telefono_whatsapp text not null default '573226145318',
  ciudad text not null default 'Cali, Valle del Cauca',
  direccion text,
  logo_url text default '/logo-don-segurito.png',
  valor_revision_predeterminado integer not null default 30000 check (valor_revision_predeterminado >= 0),
  nota_comprobante text default 'Si aceptas la reparación, la revisión no se cobra.',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Perfiles: un perfil por usuario de Supabase Auth.
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '',
  rol public.rol_usuario not null default 'tecnico',
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Técnicos. profile_id enlaza al usuario con el que el técnico entra.
-- valor_comision: si tipo = porcentaje_mano_obra, es un % entero (0 a 100);
--                 si tipo = valor_fijo, son pesos por orden cobrada.
-- ---------------------------------------------------------------------
create table public.tecnicos (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  nombre text not null,
  telefono text,
  color text not null default '#2563eb' check (color ~ '^#[0-9a-fA-F]{6}$'),
  tipo_comision public.tipo_comision not null default 'porcentaje_mano_obra',
  valor_comision integer not null default 0 check (valor_comision >= 0),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint porcentaje_valido check (
    tipo_comision <> 'porcentaje_mano_obra' or valor_comision <= 100
  )
);

-- ---------------------------------------------------------------------
-- Campañas (origen de los leads).
-- meta_campaign_id queda listo para la sincronización con Meta Ads (Fase 5).
-- ---------------------------------------------------------------------
create table public.campanas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  plataforma public.plataforma_campana not null default 'meta',
  mensaje_whatsapp text,
  meta_campaign_id text unique,
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Clientes. El teléfono se guarda normalizado (ej. 573001234567) y es único,
-- para no duplicar clientes que escriben más de una vez.
-- ---------------------------------------------------------------------
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  telefono_whatsapp text not null unique check (telefono_whatsapp ~ '^[0-9]{7,15}$'),
  direccion text,
  barrio text,
  campana_id uuid references public.campanas (id) on delete set null,
  notas text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Órdenes de servicio.
-- Los campos total_* y comision_tecnico los calcula la base de datos
-- (ver migración 2); la app no los escribe.
-- ---------------------------------------------------------------------
create table public.ordenes (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity (start with 1001) unique,
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  tecnico_id uuid references public.tecnicos (id) on delete set null,
  campana_id uuid references public.campanas (id) on delete set null,
  tipo_equipo public.tipo_equipo not null default 'lavadora',
  equipo_o_problema text not null,
  etapa public.etapa_orden not null default 'lead_nuevo',
  etapa_cambiada_at timestamptz not null default now(),
  fecha_revision timestamptz,
  diagnostico text,
  -- Revisión: precio de la visita (30.000 por defecto). Si el cliente acepta
  -- la reparación, NO se cobra (valor_revision_cobrado = 0).
  valor_revision integer not null default 30000 check (valor_revision >= 0),
  reparacion_aceptada boolean not null default false,
  valor_mano_obra integer not null default 0 check (valor_mano_obra >= 0),
  descripcion_trabajo text,
  motivo_perdida text,
  fecha_cobro timestamptz,
  metodo_pago public.metodo_pago,
  -- Calculados por la base de datos:
  valor_revision_cobrado integer not null default 0,
  total_repuestos_cliente integer not null default 0,
  costo_repuestos integer not null default 0,
  total_cobrado integer not null default 0,
  comision_tecnico integer,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ordenes_tecnico_idx on public.ordenes (tecnico_id);
create index ordenes_cliente_idx on public.ordenes (cliente_id);
create index ordenes_etapa_idx on public.ordenes (etapa);
create index ordenes_fecha_revision_idx on public.ordenes (fecha_revision);
create index ordenes_fecha_cobro_idx on public.ordenes (fecha_cobro);
create index ordenes_campana_idx on public.ordenes (campana_id);

-- ---------------------------------------------------------------------
-- Repuestos usados en cada orden.
-- ---------------------------------------------------------------------
create table public.orden_repuestos (
  id uuid primary key default gen_random_uuid(),
  orden_id uuid not null references public.ordenes (id) on delete cascade,
  descripcion text not null,
  costo_negocio integer not null default 0 check (costo_negocio >= 0),
  precio_cliente integer not null default 0 check (precio_cliente >= 0),
  cantidad integer not null default 1 check (cantidad > 0),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index orden_repuestos_orden_idx on public.orden_repuestos (orden_id);

-- ---------------------------------------------------------------------
-- Fotos de cada orden (archivo en Supabase Storage, bucket "orden-fotos").
-- storage_path tiene la forma "<orden_id>/<archivo>".
-- ---------------------------------------------------------------------
create table public.orden_fotos (
  id uuid primary key default gen_random_uuid(),
  orden_id uuid not null references public.ordenes (id) on delete cascade,
  storage_path text not null unique,
  descripcion text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint ruta_en_carpeta_de_orden check (storage_path like orden_id::text || '/%')
);

create index orden_fotos_orden_idx on public.orden_fotos (orden_id);

-- ---------------------------------------------------------------------
-- Gastos. La pauta se registra a mano por ahora (origen = manual).
-- external_id permite que la sincronización con Meta (Fase 5) no duplique.
-- ---------------------------------------------------------------------
create table public.gastos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default (now() at time zone 'America/Bogota')::date,
  categoria public.categoria_gasto not null,
  valor integer not null check (valor >= 0),
  campana_id uuid references public.campanas (id) on delete set null,
  nota text,
  origen public.origen_gasto not null default 'manual',
  external_id text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint gasto_externo_unico unique (origen, external_id)
);

create index gastos_fecha_idx on public.gastos (fecha);
create index gastos_campana_idx on public.gastos (campana_id);
