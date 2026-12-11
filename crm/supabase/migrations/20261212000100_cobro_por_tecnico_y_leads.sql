-- =====================================================================
-- Don Segurito CRM · Migración 6 (Fase 2)
--  1. El técnico puede cobrar sus órdenes, registrando el método de pago.
--     Si el pago es por transferencia, Nequi o Daviplata, debe subir la
--     captura del comprobante (ruta en Storage: "<orden_id>/pago-...").
--  2. Con comisión de valor fijo, el técnico gana su comisión aunque solo
--     se cobre la revisión (ya era así; queda documentado y probado).
--  3. Función crear_lead: registra cliente (o reutiliza el existente por
--     teléfono) y su orden en un solo paso.
-- =====================================================================

alter table public.ordenes
  add column comprobante_pago_path text,
  add constraint comprobante_en_carpeta_de_orden
    check (comprobante_pago_path is null or comprobante_pago_path like id::text || '/%');

-- Métodos de pago que exigen captura del comprobante.
create or replace function public.metodo_requiere_comprobante(p_metodo public.metodo_pago)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_metodo in ('transferencia', 'nequi', 'daviplata');
$$;

-- ---------------------------------------------------------------------
-- Qué puede cambiar un técnico (reemplaza la versión de la migración 2).
-- Ahora también: etapa "cobrado", método de pago y captura del comprobante.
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
     or new.motivo_perdida is distinct from old.motivo_perdida
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Un técnico solo puede editar diagnóstico, trabajo realizado, mano de obra, etapa y datos del cobro'
      using errcode = '42501';
  end if;

  if new.etapa is distinct from old.etapa
     and new.etapa not in ('revisado', 'cotizado', 'reparacion_aprobada', 'terminado', 'cobrado') then
    raise exception 'Un técnico no puede pasar la orden a la etapa %', new.etapa
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Validación del cobro (para admin y técnico): al quedar en "cobrado"
-- debe haber método de pago y, si aplica, captura del comprobante.
-- Corre después de los cálculos (orden alfabético: a_, b_, c_).
-- ---------------------------------------------------------------------
create or replace function private.tg_ordenes_validar_cobro()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.etapa = 'cobrado' and (tg_op = 'INSERT' or old.etapa is distinct from 'cobrado'
                                or new.metodo_pago is distinct from old.metodo_pago
                                or new.comprobante_pago_path is distinct from old.comprobante_pago_path) then
    if new.metodo_pago is null then
      raise exception 'Para cobrar la orden indica el método de pago' using errcode = '23514';
    end if;
    if public.metodo_requiere_comprobante(new.metodo_pago) and new.comprobante_pago_path is null then
      raise exception 'Para pagos por %, sube la captura del comprobante', new.metodo_pago using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger c_validar_cobro before insert or update on public.ordenes
  for each row execute function private.tg_ordenes_validar_cobro();

-- ---------------------------------------------------------------------
-- Registro rápido de lead. Corre con los permisos de quien llama (RLS):
-- solo un admin puede crear clientes y órdenes.
-- Si el teléfono ya existe, usa ese cliente (y completa datos vacíos).
-- ---------------------------------------------------------------------
create or replace function public.crear_lead(
  p_nombre text,
  p_telefono text,
  p_campana_id uuid,
  p_tipo_equipo public.tipo_equipo,
  p_problema text,
  p_barrio text default null,
  p_direccion text default null,
  p_notas text default null
)
returns table (orden_id uuid, cliente_id uuid, cliente_existia boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tel text := public.normalizar_telefono(p_telefono);
  v_cliente uuid;
  v_existia boolean := false;
  v_valor_revision integer;
begin
  if not private.es_admin() then
    raise exception 'Solo un administrador puede registrar leads' using errcode = '42501';
  end if;
  if coalesce(trim(p_nombre), '') = '' then
    raise exception 'Escribe el nombre del cliente' using errcode = '23514';
  end if;
  if v_tel is null or v_tel !~ '^[0-9]{7,15}$' then
    raise exception 'El teléfono no es válido' using errcode = '23514';
  end if;
  if coalesce(trim(p_problema), '') = '' then
    raise exception 'Describe el equipo o el problema' using errcode = '23514';
  end if;

  select c.id into v_cliente from public.clientes c where c.telefono_whatsapp = v_tel;
  if v_cliente is null then
    insert into public.clientes (nombre, telefono_whatsapp, campana_id, barrio, direccion, notas)
    values (trim(p_nombre), v_tel, p_campana_id, nullif(trim(p_barrio), ''), nullif(trim(p_direccion), ''), nullif(trim(p_notas), ''))
    returning id into v_cliente;
  else
    v_existia := true;
    update public.clientes c set
      barrio = coalesce(c.barrio, nullif(trim(p_barrio), '')),
      direccion = coalesce(c.direccion, nullif(trim(p_direccion), '')),
      campana_id = coalesce(c.campana_id, p_campana_id)
    where c.id = v_cliente;
  end if;

  select valor_revision_predeterminado into v_valor_revision from public.configuracion_negocio where id = 1;

  return query
  insert into public.ordenes (cliente_id, campana_id, tipo_equipo, equipo_o_problema, etapa, valor_revision)
  values (v_cliente, p_campana_id, p_tipo_equipo, trim(p_problema), 'lead_nuevo', coalesce(v_valor_revision, 30000))
  returning id, v_cliente, v_existia;
end;
$$;

grant execute on function public.crear_lead(text, text, uuid, public.tipo_equipo, text, text, text, text) to authenticated;
revoke execute on function public.crear_lead(text, text, uuid, public.tipo_equipo, text, text, text, text) from anon, public;
grant execute on function public.metodo_requiere_comprobante(public.metodo_pago) to authenticated;

-- ---------------------------------------------------------------------
-- Si se cobra una orden con mano de obra o repuestos, hubo reparación:
-- la revisión no se cobra aunque nadie haya pasado por "reparación
-- aprobada". Corre entre a_proteger_ordenes y b_calcular_ordenes.
-- ---------------------------------------------------------------------
create or replace function private.tg_ordenes_reparacion_al_cobrar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.etapa = 'cobrado' and (tg_op = 'INSERT' or old.etapa is distinct from 'cobrado') then
    if new.valor_mano_obra > 0
       or exists (select 1 from public.orden_repuestos r where r.orden_id = new.id) then
      new.reparacion_aceptada := true;
    end if;
  end if;
  return new;
end;
$$;

create trigger b0_reparacion_al_cobrar before insert or update on public.ordenes
  for each row execute function private.tg_ordenes_reparacion_al_cobrar();
