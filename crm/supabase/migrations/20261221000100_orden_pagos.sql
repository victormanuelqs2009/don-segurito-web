-- ---------------------------------------------------------------------
-- Abonos de la orden: un registro por cada pago parcial del cliente.
--
-- ordenes.abono pasa a ser la suma de los abonos (la calcula la base de
-- datos). El saldo es total - abono. El cobro final sigue igual
-- (etapa "cobrado", método y captura en la orden), así que finanzas y
-- comisiones no cambian.
-- ---------------------------------------------------------------------
create table public.orden_pagos (
  id uuid primary key default gen_random_uuid(),
  orden_id uuid not null references public.ordenes (id) on delete cascade,
  valor integer not null check (valor > 0),
  metodo public.metodo_pago not null,
  nota text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index orden_pagos_orden_idx on public.orden_pagos (orden_id, created_at);

alter table public.orden_pagos enable row level security;
grant select, insert, delete on public.orden_pagos to authenticated;

create policy "pagos: admin todo" on public.orden_pagos
  for all to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

create policy "pagos: tecnico ve los de sus ordenes" on public.orden_pagos
  for select to authenticated
  using (private.es_mi_orden(orden_id));

create policy "pagos: tecnico registra en sus ordenes abiertas" on public.orden_pagos
  for insert to authenticated
  with check (private.es_mi_orden(orden_id) and private.orden_abierta(orden_id));

-- Antes de guardar: la orden debe estar abierta y el total abonado no puede
-- pasar del valor de la reparación (servicio + repuestos).
create or replace function private.tg_orden_pagos_validar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
  v_abonado integer;
begin
  if auth.uid() is not null and not (private.es_admin() or private.es_mi_orden(new.orden_id)) then
    raise exception 'No puedes modificar esta orden' using errcode = '42501';
  end if;
  if not private.orden_abierta(new.orden_id) then
    raise exception 'La orden ya está cerrada: no se pueden registrar abonos' using errcode = '42501';
  end if;
  select o.valor_mano_obra + o.total_repuestos_cliente into v_total from public.ordenes o where o.id = new.orden_id;
  select coalesce(sum(p.valor), 0) into v_abonado from public.orden_pagos p where p.orden_id = new.orden_id;
  if v_total is null or v_total = 0 then
    raise exception 'Primero pon el valor del servicio o los repuestos' using errcode = '22023';
  end if;
  if v_abonado + new.valor > v_total then
    raise exception 'El abono pasa del total: el saldo es %', v_total - v_abonado using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger a_validar_pago before insert on public.orden_pagos
  for each row execute function private.tg_orden_pagos_validar();

-- Después de guardar o borrar: ordenes.abono = suma de los abonos.
create or replace function private.tg_orden_pagos_sumar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orden uuid := coalesce(new.orden_id, old.orden_id);
begin
  update public.ordenes o
     set abono = (select coalesce(sum(p.valor), 0) from public.orden_pagos p where p.orden_id = v_orden)
   where o.id = v_orden;
  return null;
end;
$$;

create trigger b_sumar_pagos after insert or delete on public.orden_pagos
  for each row execute function private.tg_orden_pagos_sumar();

-- Los abonos que ya estaban guardados como un número pasan al historial.
insert into public.orden_pagos (orden_id, valor, metodo, nota, created_by, created_at)
select o.id, o.abono, 'otro', 'Abono registrado antes del historial', null, o.updated_at
  from public.ordenes o
 where o.abono > 0;

-- ordenes.abono ya no se escribe a mano: solo por los abonos.
create or replace function private.tg_ordenes_abono_protegido()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.abono is distinct from old.abono and pg_trigger_depth() <= 1 then
    new.abono := old.abono;
  end if;
  return new;
end;
$$;

create trigger a0_abono_protegido before update on public.ordenes
  for each row execute function private.tg_ordenes_abono_protegido();
