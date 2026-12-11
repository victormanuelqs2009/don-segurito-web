-- ---------------------------------------------------------------------
-- Orden de servicio en PDF (cuando el cliente aprueba la reparación).
--
--   clientes.cedula, tecnicos.cedula  -> salen en la orden y en las firmas
--   ordenes.abono                     -> lo que el cliente deja de anticipo
--   configuracion_negocio.cuenta_*    -> cuenta para que el cliente transfiera
--   configuracion_negocio.condiciones_orden -> texto de garantía/condiciones
--
-- El abono es solo informativo (saldo = total - abono); no cambia los
-- cálculos de cobro, comisiones ni finanzas.
-- ---------------------------------------------------------------------
alter table public.clientes
  add column cedula text check (cedula is null or cedula ~ '^[0-9A-Za-z.\- ]{3,20}$');

alter table public.tecnicos
  add column cedula text check (cedula is null or cedula ~ '^[0-9A-Za-z.\- ]{3,20}$');

alter table public.ordenes
  add column abono integer not null default 0 check (abono >= 0);

alter table public.configuracion_negocio
  add column nit text,
  add column cuenta_banco text,
  add column cuenta_tipo text,
  add column cuenta_numero text,
  add column cuenta_titular text,
  add column cuenta_documento text,
  add column condiciones_orden text default
    'Garantía de 30 días sobre la mano de obra y los repuestos instalados, contada desde la entrega. '
    || 'La garantía no cubre daños por mal uso, golpes, humedad o variaciones de voltaje. '
    || 'El saldo se paga al terminar la reparación. Los equipos no reclamados en 30 días después de avisar generan bodegaje.';

-- El técnico asignado puede registrar la cédula del cliente de su orden
-- (la tabla clientes solo la edita el admin).
create or replace function public.guardar_cedula_cliente(p_orden_id uuid, p_cedula text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cedula text := nullif(btrim(p_cedula), '');
begin
  if not (private.es_admin() or (private.es_mi_orden(p_orden_id) and private.orden_abierta(p_orden_id))) then
    raise exception 'No puedes modificar esta orden' using errcode = '42501';
  end if;
  update public.clientes c
     set cedula = v_cedula
    from public.ordenes o
   where o.id = p_orden_id and c.id = o.cliente_id;
end;
$$;

revoke all on function public.guardar_cedula_cliente(uuid, text) from public, anon;
grant execute on function public.guardar_cedula_cliente(uuid, text) to authenticated;
