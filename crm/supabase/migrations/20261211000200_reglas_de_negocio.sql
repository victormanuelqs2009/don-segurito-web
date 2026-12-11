-- =====================================================================
-- Don Segurito CRM · Migración 2: funciones auxiliares y reglas de negocio
-- =====================================================================

-- ---------------------------------------------------------------------
-- Quién es el usuario actual (se usan en las políticas RLS).
-- security definer: leen profiles/tecnicos sin pasar por RLS, evitando
-- recursión. search_path vacío para que no se puedan secuestrar.
-- ---------------------------------------------------------------------
create or replace function private.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.rol = 'admin' and p.activo
  );
$$;

create or replace function private.mi_tecnico_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select t.id
  from public.tecnicos t
  join public.profiles p on p.id = t.profile_id
  where p.id = auth.uid() and p.activo and p.rol = 'tecnico' and t.activo
  limit 1;
$$;

-- ¿La orden está asignada al técnico que hace la consulta?
create or replace function private.es_mi_orden(p_orden_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.ordenes o
    where o.id = p_orden_id
      and o.tecnico_id is not null
      and o.tecnico_id = private.mi_tecnico_id()
  );
$$;

-- ¿La orden se puede modificar (no está cobrada ni perdida)?
create or replace function private.orden_abierta(p_orden_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.ordenes o
    where o.id = p_orden_id and o.etapa not in ('cobrado', 'perdido')
  );
$$;

-- ¿El cliente tiene alguna orden asignada al técnico actual?
create or replace function private.es_mi_cliente(p_cliente_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.ordenes o
    where o.cliente_id = p_cliente_id
      and o.tecnico_id is not null
      and o.tecnico_id = private.mi_tecnico_id()
  );
$$;

grant usage on schema private to authenticated;
revoke all on all functions in schema private from public;
grant execute on function
  private.es_admin(),
  private.mi_tecnico_id(),
  private.es_mi_orden(uuid),
  private.orden_abierta(uuid),
  private.es_mi_cliente(uuid)
to authenticated;

-- ---------------------------------------------------------------------
-- Teléfonos: solo dígitos y con indicativo 57 (Colombia).
--   "300 123 4567" -> "573001234567"   "+57 300-123-4567" -> "573001234567"
-- ---------------------------------------------------------------------
create or replace function public.normalizar_telefono(p_telefono text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when d is null or d = '' then null
    when length(d) = 10 and left(d, 1) = '3' then '57' || d
    else d
  end
  from (select regexp_replace(coalesce(p_telefono, ''), '[^0-9]', '', 'g') as d) s;
$$;

create or replace function private.tg_clientes_normalizar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.telefono_whatsapp := public.normalizar_telefono(new.telefono_whatsapp);
  return new;
end;
$$;

create trigger clientes_normalizar_telefono
  before insert or update of telefono_whatsapp on public.clientes
  for each row execute function private.tg_clientes_normalizar();

-- ---------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------
create or replace function private.tg_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_updated_at before update on public.profiles
  for each row execute function private.tg_updated_at();
create trigger set_updated_at before update on public.tecnicos
  for each row execute function private.tg_updated_at();
create trigger set_updated_at before update on public.campanas
  for each row execute function private.tg_updated_at();
create trigger set_updated_at before update on public.clientes
  for each row execute function private.tg_updated_at();
create trigger set_updated_at before update on public.ordenes
  for each row execute function private.tg_updated_at();
create trigger set_updated_at before update on public.configuracion_negocio
  for each row execute function private.tg_updated_at();

-- ---------------------------------------------------------------------
-- Perfil automático al crear un usuario en Supabase Auth.
-- Todo usuario nuevo empieza como "tecnico" (sin ver nada hasta que un
-- admin lo enlace a un técnico). Los admin se asignan a mano.
-- ---------------------------------------------------------------------
create or replace function private.tg_nuevo_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, nombre, rol)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'nombre', ''), split_part(coalesce(new.email, ''), '@', 1)),
    'tecnico'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.tg_nuevo_usuario();

-- ---------------------------------------------------------------------
-- Perfiles: solo un admin cambia rol o estado (nadie se auto-asciende).
-- ---------------------------------------------------------------------
create or replace function private.tg_profiles_proteger()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and not private.es_admin()
     and (new.rol is distinct from old.rol or new.activo is distinct from old.activo or new.id is distinct from old.id) then
    raise exception 'Solo un administrador puede cambiar el rol o el estado de un usuario'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger a_proteger_profiles before update on public.profiles
  for each row execute function private.tg_profiles_proteger();

-- ---------------------------------------------------------------------
-- Órdenes · paso 1: qué puede cambiar un técnico.
-- El técnico solo puede registrar diagnóstico, trabajo realizado, mano de
-- obra y avanzar la etapa entre "revisado" y "terminado". Cobrar, perder,
-- reasignar, reagendar o cambiar precios de revisión es tarea del admin.
-- (auth.uid() nulo = proceso interno/servicio, no se restringe.)
-- ---------------------------------------------------------------------
create or replace function private.tg_ordenes_proteger()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null or private.es_admin() then
    return new;
  end if;

  if old.etapa in ('cobrado', 'perdido') then
    raise exception 'La orden % ya está cerrada (%); solo un administrador puede modificarla', old.numero, old.etapa
      using errcode = '42501';
  end if;

  if new.cliente_id is distinct from old.cliente_id
     or new.tecnico_id is distinct from old.tecnico_id
     or new.campana_id is distinct from old.campana_id
     or new.fecha_revision is distinct from old.fecha_revision
     or new.valor_revision is distinct from old.valor_revision
     or new.reparacion_aceptada is distinct from old.reparacion_aceptada
     or new.fecha_cobro is distinct from old.fecha_cobro
     or new.metodo_pago is distinct from old.metodo_pago
     or new.motivo_perdida is distinct from old.motivo_perdida
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Un técnico solo puede editar diagnóstico, trabajo realizado, mano de obra y etapa'
      using errcode = '42501';
  end if;

  if new.etapa is distinct from old.etapa
     and new.etapa not in ('revisado', 'cotizado', 'reparacion_aprobada', 'terminado') then
    raise exception 'Un técnico no puede pasar la orden a la etapa %', new.etapa
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Órdenes · paso 2: cálculos (corre después del paso 1, orden alfabético).
--
--   valor_revision_cobrado = 0 si reparacion_aceptada, si no valor_revision
--   total_repuestos_cliente = Σ precio_cliente × cantidad
--   costo_repuestos         = Σ costo_negocio × cantidad
--   total_cobrado           = valor_revision_cobrado + valor_mano_obra
--                             + total_repuestos_cliente
--   comision_tecnico        = se calcula y CONGELA al pasar a "cobrado":
--        porcentaje_mano_obra -> round(valor_mano_obra × % / 100)
--        valor_fijo           -> valor fijo
--
-- reparacion_aceptada se marca sola al llegar a "reparacion_aprobada" o
-- "terminado", y se desmarca si la orden vuelve a una etapa anterior.
-- ---------------------------------------------------------------------
create or replace function private.tg_ordenes_calcular()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo public.tipo_comision;
  v_valor integer;
begin
  -- La campaña de la orden se toma del cliente si no se indica.
  if tg_op = 'INSERT' and new.campana_id is null then
    select c.campana_id into new.campana_id from public.clientes c where c.id = new.cliente_id;
  end if;

  if tg_op = 'INSERT' or new.etapa is distinct from old.etapa then
    new.etapa_cambiada_at := now();
    if new.etapa in ('reparacion_aprobada', 'terminado') then
      new.reparacion_aceptada := true;
    elsif new.etapa in ('lead_nuevo', 'revision_agendada', 'revisado', 'cotizado') then
      new.reparacion_aceptada := false;
    end if;
  end if;

  select
    coalesce(sum(r.precio_cliente * r.cantidad), 0),
    coalesce(sum(r.costo_negocio * r.cantidad), 0)
  into new.total_repuestos_cliente, new.costo_repuestos
  from public.orden_repuestos r
  where r.orden_id = new.id;

  new.valor_revision_cobrado := case when new.reparacion_aceptada then 0 else new.valor_revision end;
  new.total_cobrado := new.valor_revision_cobrado + new.valor_mano_obra + new.total_repuestos_cliente;

  if new.etapa = 'cobrado' then
    if tg_op = 'INSERT' or old.etapa is distinct from 'cobrado' then
      -- Al cobrar: fecha de cobro y comisión congelada.
      new.fecha_cobro := coalesce(new.fecha_cobro, now());
      select t.tipo_comision, t.valor_comision into v_tipo, v_valor
      from public.tecnicos t where t.id = new.tecnico_id;
      new.comision_tecnico := case
        when new.tecnico_id is null or v_tipo is null then 0
        when v_tipo = 'porcentaje_mano_obra' then round(new.valor_mano_obra * v_valor / 100.0)::integer
        else v_valor
      end;
    else
      -- Ya cobrada: la comisión no cambia aunque cambie la configuración.
      new.comision_tecnico := old.comision_tecnico;
    end if;
  else
    new.comision_tecnico := null;
    new.fecha_cobro := null;
  end if;

  return new;
end;
$$;

create trigger a_proteger_ordenes before update on public.ordenes
  for each row execute function private.tg_ordenes_proteger();

create trigger b_calcular_ordenes before insert or update on public.ordenes
  for each row execute function private.tg_ordenes_calcular();

-- Recalcular la orden cuando cambian sus repuestos.
create or replace function private.tg_repuestos_recalcular()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    update public.ordenes set updated_at = now() where id = old.orden_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and (tg_op = 'INSERT' or new.orden_id is distinct from old.orden_id) then
    update public.ordenes set updated_at = now() where id = new.orden_id;
  end if;
  return null;
end;
$$;

create trigger recalcular_orden
  after insert or update or delete on public.orden_repuestos
  for each row execute function private.tg_repuestos_recalcular();
