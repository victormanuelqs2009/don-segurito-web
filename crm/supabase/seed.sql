-- =====================================================================
-- Don Segurito CRM · DATOS DE EJEMPLO (para probar)
--
-- ANTES DE CORRERLO:
--   1. Crea los usuarios en Supabase > Authentication > Users > "Add user"
--      (con su correo y una contraseña que solo ustedes conozcan).
--   2. Cambia los correos de abajo por los reales.
--   3. Pega todo este archivo en Supabase > SQL Editor y dale "Run".
--
-- Si un correo no existe todavía, se crea igual el técnico (sin usuario) y
-- luego lo puedes enlazar. Se puede borrar todo con borrar_datos_demo.sql.
-- =====================================================================

do $$
declare
  -- ✏️ CAMBIA ESTOS CORREOS ------------------------------------------------
  admin_1_email   text := 'admin1@donsegurito.com';
  admin_1_nombre  text := 'Administrador 1';
  admin_2_email   text := 'admin2@donsegurito.com';
  admin_2_nombre  text := 'Administrador 2';
  tecnico_1_email text := 'tecnico1@donsegurito.com';
  tecnico_2_email text := 'tecnico2@donsegurito.com';
  -- ------------------------------------------------------------------------

  hoy date := (now() at time zone 'America/Bogota')::date;
  u uuid;
  t1 uuid; t2 uuid;
  c_lav uuid; c_nev uuid; c_ref uuid;
  cl1 uuid; cl2 uuid; cl3 uuid; cl4 uuid; cl5 uuid; cl6 uuid; cl7 uuid; cl8 uuid; cl9 uuid;
  o uuid;
begin
  if exists (select 1 from public.campanas) then
    raise notice 'Ya hay campañas creadas: no se cargan datos de ejemplo otra vez.';
    return;
  end if;

  -- Administradores
  update public.profiles p set rol = 'admin', nombre = admin_1_nombre, activo = true
  from auth.users au where au.id = p.id and lower(au.email) = lower(admin_1_email);
  update public.profiles p set rol = 'admin', nombre = admin_2_nombre, activo = true
  from auth.users au where au.id = p.id and lower(au.email) = lower(admin_2_email);

  -- Técnicos
  select id into u from auth.users where lower(email) = lower(tecnico_1_email);
  if u is not null then
    update public.profiles set rol = 'tecnico', nombre = 'Carlos Ramírez', activo = true where id = u;
  end if;
  insert into public.tecnicos (profile_id, nombre, telefono, color, tipo_comision, valor_comision)
  values (u, 'Carlos Ramírez', '573001112233', '#2563eb', 'porcentaje_mano_obra', 30)
  returning id into t1;

  u := null;
  select id into u from auth.users where lower(email) = lower(tecnico_2_email);
  if u is not null then
    update public.profiles set rol = 'tecnico', nombre = 'Andrés Mejía', activo = true where id = u;
  end if;
  insert into public.tecnicos (profile_id, nombre, telefono, color, tipo_comision, valor_comision)
  values (u, 'Andrés Mejía', '573004445566', '#ea580c', 'valor_fijo', 25000)
  returning id into t2;

  -- Campañas
  insert into public.campanas (nombre, plataforma, mensaje_whatsapp)
  values ('Lavadoras a domicilio', 'meta', 'Hola Don Segurito, vi el anuncio y necesito revisar mi lavadora')
  returning id into c_lav;
  insert into public.campanas (nombre, plataforma, mensaje_whatsapp)
  values ('Nevera que no enfría', 'meta', 'Hola Don Segurito, mi nevera no está enfriando')
  returning id into c_nev;
  insert into public.campanas (nombre, plataforma, mensaje_whatsapp)
  values ('Referidos de clientes', 'referido', null)
  returning id into c_ref;

  -- Clientes (teléfonos de ejemplo, no reales)
  insert into public.clientes (nombre, telefono_whatsapp, direccion, barrio, campana_id, notas)
  values ('María Fernanda López', '300 000 0001', 'Cra 66 # 9-20', 'El Ingenio', c_lav, 'Prefiere en la mañana')
  returning id into cl1;
  insert into public.clientes (nombre, telefono_whatsapp, direccion, barrio, campana_id)
  values ('Jorge Castillo', '300 000 0002', 'Cl 5 # 38-14', 'San Fernando', c_nev) returning id into cl2;
  insert into public.clientes (nombre, telefono_whatsapp, direccion, barrio, campana_id)
  values ('Luz Dary Ocampo', '300 000 0003', 'Av 6N # 25-40', 'Granada', c_lav) returning id into cl3;
  insert into public.clientes (nombre, telefono_whatsapp, direccion, barrio, campana_id)
  values ('Hernán Valencia', '300 000 0004', 'Cl 70 # 1A-30', 'Floralia', c_nev) returning id into cl4;
  insert into public.clientes (nombre, telefono_whatsapp, direccion, barrio, campana_id, notas)
  values ('Paola Andrea Gómez', '+57 300 000 0005', 'Cra 100 # 16-50', 'Ciudad Jardín', c_ref, 'Referida por María Fernanda')
  returning id into cl5;
  insert into public.clientes (nombre, telefono_whatsapp, direccion, barrio, campana_id)
  values ('Diego Arango', '300-000-0006', 'Cl 13 # 50-10', 'Departamental', c_lav) returning id into cl6;
  insert into public.clientes (nombre, telefono_whatsapp, direccion, barrio, campana_id)
  values ('Sandra Muñoz', '300 000 0007', 'Cra 39 # 26B-15', 'Villa del Sur', c_nev) returning id into cl7;
  insert into public.clientes (nombre, telefono_whatsapp, direccion, barrio, campana_id)
  values ('Ricardo Benítez', '300 000 0008', null, 'Pance', c_lav) returning id into cl8;
  insert into public.clientes (nombre, telefono_whatsapp, direccion, barrio, campana_id)
  values ('Gloria Patricia Rojas', '300 000 0009', 'Cl 44 # 4N-22', 'La Flora', c_nev) returning id into cl9;

  -- Órdenes en distintas etapas -----------------------------------------
  -- 1. Lead nuevo, sin técnico
  insert into public.ordenes (cliente_id, tipo_equipo, equipo_o_problema, etapa)
  values (cl8, 'lavadora', 'Lavadora LG no centrifuga', 'lead_nuevo');

  -- 2. Revisión agendada HOY 10:00 con Carlos
  insert into public.ordenes (cliente_id, tecnico_id, tipo_equipo, equipo_o_problema, etapa, fecha_revision)
  values (cl1, t1, 'lavadora', 'Lavadora Samsung bota agua por debajo', 'revision_agendada',
          (hoy + time '10:00') at time zone 'America/Bogota');

  -- 3. Revisión agendada HOY 15:00 con Andrés
  insert into public.ordenes (cliente_id, tecnico_id, tipo_equipo, equipo_o_problema, etapa, fecha_revision)
  values (cl2, t2, 'nevera', 'Nevera Haceb no enfría abajo', 'revision_agendada',
          (hoy + time '15:00') at time zone 'America/Bogota');

  -- 4. Revisión agendada MAÑANA con Carlos
  insert into public.ordenes (cliente_id, tecnico_id, tipo_equipo, equipo_o_problema, etapa, fecha_revision)
  values (cl9, t1, 'nevera', 'Nevera Mabe hace ruido fuerte', 'revision_agendada',
          (hoy + 1 + time '09:00') at time zone 'America/Bogota');

  -- 5. Revisado (Andrés), pendiente cotizar
  insert into public.ordenes (cliente_id, tecnico_id, tipo_equipo, equipo_o_problema, etapa, fecha_revision, diagnostico)
  values (cl4, t2, 'nevera', 'Nevera Whirlpool se congela todo', 'revisado',
          (hoy - 1 + time '11:00') at time zone 'America/Bogota', 'Termostato dañado');

  -- 6. Cotizado (Carlos)
  insert into public.ordenes (cliente_id, tecnico_id, tipo_equipo, equipo_o_problema, etapa, fecha_revision, diagnostico, valor_mano_obra)
  values (cl3, t1, 'lavadora', 'Lavadora Whirlpool no prende', 'cotizado',
          (hoy - 2 + time '14:00') at time zone 'America/Bogota', 'Tarjeta electrónica con falla', 120000)
  returning id into o;
  insert into public.orden_repuestos (orden_id, descripcion, costo_negocio, precio_cliente, cantidad)
  values (o, 'Tarjeta electrónica', 180000, 250000, 1);

  -- 7. Reparación aprobada (Andrés)
  insert into public.ordenes (cliente_id, tecnico_id, tipo_equipo, equipo_o_problema, etapa, fecha_revision, diagnostico, valor_mano_obra)
  values (cl7, t2, 'nevera', 'Nevera Samsung gotea agua', 'reparacion_aprobada',
          (hoy - 2 + time '10:00') at time zone 'America/Bogota', 'Ducto de desagüe tapado y empaque roto', 90000)
  returning id into o;
  insert into public.orden_repuestos (orden_id, descripcion, costo_negocio, precio_cliente, cantidad)
  values (o, 'Empaque de puerta', 45000, 70000, 1);

  -- 8. Terminado, pendiente de cobro (Carlos)
  insert into public.ordenes (cliente_id, tecnico_id, tipo_equipo, equipo_o_problema, etapa, fecha_revision, diagnostico, valor_mano_obra, descripcion_trabajo)
  values (cl6, t1, 'lavadora', 'Lavadora Mabe no desagua', 'terminado',
          (hoy - 3 + time '16:00') at time zone 'America/Bogota', 'Bomba de desagüe quemada', 80000, 'Cambio de bomba de desagüe y limpieza de filtro')
  returning id into o;
  insert into public.orden_repuestos (orden_id, descripcion, costo_negocio, precio_cliente, cantidad)
  values (o, 'Bomba de desagüe', 35000, 60000, 1);

  -- 9. Cobrado con reparación (Carlos, 30% de mano de obra): revisión NO se cobra
  insert into public.ordenes (cliente_id, tecnico_id, tipo_equipo, equipo_o_problema, etapa, reparacion_aceptada, fecha_revision,
                              diagnostico, valor_mano_obra, descripcion_trabajo, fecha_cobro, metodo_pago)
  values (cl5, t1, 'lavadora', 'Lavadora Electrolux no gira', 'cobrado', true,
          (hoy - 6 + time '09:00') at time zone 'America/Bogota', 'Correa rota y carbones gastados', 100000,
          'Cambio de correa y carbones del motor', (hoy - 5 + time '17:00') at time zone 'America/Bogota', 'efectivo')
  returning id into o;
  insert into public.orden_repuestos (orden_id, descripcion, costo_negocio, precio_cliente, cantidad)
  values (o, 'Correa', 15000, 30000, 1), (o, 'Carbones de motor (par)', 12000, 25000, 2);

  -- 10. Cobrado SOLO revisión (Andrés): el cliente no aceptó la reparación, paga 30.000
  insert into public.ordenes (cliente_id, tecnico_id, tipo_equipo, equipo_o_problema, etapa, fecha_revision, diagnostico,
                              fecha_cobro, metodo_pago)
  values (cl2, t2, 'nevera', 'Nevera vieja no enfría (segunda nevera)', 'cobrado',
          (hoy - 10 + time '11:00') at time zone 'America/Bogota', 'Compresor dañado, no vale la pena reparar',
          (hoy - 10 + time '12:00') at time zone 'America/Bogota', 'efectivo');

  -- 11. Perdido
  insert into public.ordenes (cliente_id, tipo_equipo, equipo_o_problema, etapa, motivo_perdida)
  values (cl4, 'lavadora', 'Preguntó precio de lavadora nueva', 'perdido', 'Buscaba comprar, no reparar');

  -- Gastos de pauta y otros ---------------------------------------------
  insert into public.gastos (fecha, categoria, valor, campana_id, nota) values
    (date_trunc('month', hoy)::date,          'pauta', 150000, c_lav, 'Recarga Meta lavadoras'),
    (date_trunc('month', hoy)::date + 7,      'pauta', 120000, c_nev, 'Recarga Meta neveras'),
    (date_trunc('month', hoy)::date - 20,     'pauta', 200000, c_lav, 'Recarga Meta mes anterior'),
    (hoy - 2,                                 'transporte', 18000, null, 'Taxi a Ciudad Jardín'),
    (hoy - 4,                                 'herramientas', 65000, null, 'Multímetro nuevo');

  raise notice 'Datos de ejemplo cargados.';
end;
$$;
