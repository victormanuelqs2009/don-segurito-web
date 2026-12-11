-- =====================================================================
-- Don Segurito CRM · Migración 3: permisos y políticas RLS por rol
--
-- Resumen:
--   admin   -> lee y escribe todo.
--   tecnico -> solo sus órdenes (y los repuestos, fotos y clientes de esas
--              órdenes), su propio registro de técnico y su perfil.
--              No ve campañas, gastos, ni nada de otros técnicos.
--   anon    -> nada (sin sesión no se ve ningún dato).
-- =====================================================================

-- Permisos de tabla explícitos. RLS decide qué filas.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- Lo que se cree después en public tampoco queda abierto a anon.
alter default privileges in schema public revoke all on tables from anon;

alter table public.configuracion_negocio enable row level security;
alter table public.profiles enable row level security;
alter table public.tecnicos enable row level security;
alter table public.campanas enable row level security;
alter table public.clientes enable row level security;
alter table public.ordenes enable row level security;
alter table public.orden_repuestos enable row level security;
alter table public.orden_fotos enable row level security;
alter table public.gastos enable row level security;

-- ---------------------------------------------------------------------
-- configuracion_negocio: todos los usuarios activos la leen (comprobante);
-- solo admin la cambia.
-- ---------------------------------------------------------------------
create policy "config: leer usuarios activos" on public.configuracion_negocio
  for select to authenticated
  using ((select private.es_admin()) or (select private.mi_tecnico_id()) is not null);

create policy "config: admin modifica" on public.configuracion_negocio
  for update to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create policy "profiles: ver el propio" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: admin ve todos" on public.profiles
  for select to authenticated
  using ((select private.es_admin()));

create policy "profiles: admin modifica" on public.profiles
  for update to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

create policy "profiles: admin borra" on public.profiles
  for delete to authenticated
  using ((select private.es_admin()));
-- (Los perfiles los crea el trigger al registrar el usuario; no hay insert.)

-- ---------------------------------------------------------------------
-- tecnicos
-- ---------------------------------------------------------------------
create policy "tecnicos: admin todo" on public.tecnicos
  for all to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

create policy "tecnicos: ver el propio" on public.tecnicos
  for select to authenticated
  using (id = (select private.mi_tecnico_id()));

-- ---------------------------------------------------------------------
-- campanas y gastos: solo admin
-- ---------------------------------------------------------------------
create policy "campanas: admin todo" on public.campanas
  for all to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

create policy "gastos: admin todo" on public.gastos
  for all to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

-- ---------------------------------------------------------------------
-- clientes: admin todo; técnico solo lee los clientes de sus órdenes.
-- ---------------------------------------------------------------------
create policy "clientes: admin todo" on public.clientes
  for all to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

create policy "clientes: tecnico ve los de sus ordenes" on public.clientes
  for select to authenticated
  using (private.es_mi_cliente(id));

-- ---------------------------------------------------------------------
-- ordenes: admin todo; técnico lee y edita solo las asignadas a él.
-- (Qué columnas puede cambiar lo controla el trigger a_proteger_ordenes.)
-- ---------------------------------------------------------------------
create policy "ordenes: admin todo" on public.ordenes
  for all to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

create policy "ordenes: tecnico ve las suyas" on public.ordenes
  for select to authenticated
  using (tecnico_id is not null and tecnico_id = (select private.mi_tecnico_id()));

create policy "ordenes: tecnico edita las suyas" on public.ordenes
  for update to authenticated
  using (tecnico_id is not null and tecnico_id = (select private.mi_tecnico_id()))
  with check (tecnico_id is not null and tecnico_id = (select private.mi_tecnico_id()));

-- ---------------------------------------------------------------------
-- orden_repuestos: admin todo; técnico ve los de sus órdenes y los
-- agrega/edita/borra mientras la orden esté abierta.
-- ---------------------------------------------------------------------
create policy "repuestos: admin todo" on public.orden_repuestos
  for all to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

create policy "repuestos: tecnico ve los de sus ordenes" on public.orden_repuestos
  for select to authenticated
  using (private.es_mi_orden(orden_id));

create policy "repuestos: tecnico agrega en sus ordenes abiertas" on public.orden_repuestos
  for insert to authenticated
  with check (private.es_mi_orden(orden_id) and private.orden_abierta(orden_id));

create policy "repuestos: tecnico edita en sus ordenes abiertas" on public.orden_repuestos
  for update to authenticated
  using (private.es_mi_orden(orden_id) and private.orden_abierta(orden_id))
  with check (private.es_mi_orden(orden_id) and private.orden_abierta(orden_id));

create policy "repuestos: tecnico borra en sus ordenes abiertas" on public.orden_repuestos
  for delete to authenticated
  using (private.es_mi_orden(orden_id) and private.orden_abierta(orden_id));

-- ---------------------------------------------------------------------
-- orden_fotos: igual que repuestos.
-- ---------------------------------------------------------------------
create policy "fotos: admin todo" on public.orden_fotos
  for all to authenticated
  using ((select private.es_admin()))
  with check ((select private.es_admin()));

create policy "fotos: tecnico ve las de sus ordenes" on public.orden_fotos
  for select to authenticated
  using (private.es_mi_orden(orden_id));

create policy "fotos: tecnico agrega en sus ordenes abiertas" on public.orden_fotos
  for insert to authenticated
  with check (private.es_mi_orden(orden_id) and private.orden_abierta(orden_id));

create policy "fotos: tecnico borra en sus ordenes abiertas" on public.orden_fotos
  for delete to authenticated
  using (private.es_mi_orden(orden_id) and private.orden_abierta(orden_id));
