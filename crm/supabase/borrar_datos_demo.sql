-- =====================================================================
-- Borra TODOS los datos de negocio (clientes, órdenes, repuestos, fotos,
-- gastos, campañas y técnicos). NO borra usuarios ni la configuración.
-- Úsalo para quitar los datos de ejemplo antes de empezar a trabajar real.
-- ⚠️ No se puede deshacer.
-- =====================================================================
begin;
delete from public.orden_fotos;
delete from public.orden_repuestos;
delete from public.ordenes;
delete from public.clientes;
delete from public.gastos;
delete from public.campanas;
delete from public.tecnicos;
commit;
