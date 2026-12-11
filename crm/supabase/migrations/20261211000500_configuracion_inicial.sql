-- =====================================================================
-- Don Segurito CRM · Migración 5: datos del negocio (para el comprobante)
-- =====================================================================
insert into public.configuracion_negocio (id, nombre, telefono_whatsapp, ciudad, direccion, valor_revision_predeterminado)
values (1, 'Don Segurito', '573226145318', 'Cali, Valle del Cauca', null, 30000)
on conflict (id) do nothing;
