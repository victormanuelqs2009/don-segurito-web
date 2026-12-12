// Pruebas de seguridad (RLS) y reglas de negocio de la base de datos.
//
// Crea una base de datos temporal, aplica las migraciones y el seed, y
// verifica, entre otras cosas, que un técnico NO puede leer ni modificar
// datos de otros técnicos.
//
// Uso:  npm run test:db
// Requiere un Postgres local. Por defecto usa
//   postgresql://postgres:postgres@localhost:5432/postgres
// (se puede cambiar con la variable TEST_DATABASE_URL).

import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));
const supabaseDir = join(here, "..");
const adminUrl = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/postgres";
const testDb = "don_segurito_test";

const EMAILS = {
  admin: "admin1@donsegurito.com",
  tec1: "tecnico1@donsegurito.com",
  tec2: "tecnico2@donsegurito.com",
  nuevo: "sin-asignar@donsegurito.com",
};

let db; // conexión como superusuario a la base de pruebas
const ids = {}; // ids de usuarios y técnicos

function urlFor(database) {
  const u = new URL(adminUrl);
  u.pathname = `/${database}`;
  return u.toString();
}

/** Ejecuta fn dentro de una transacción como el usuario indicado y la deshace. */
async function as(userId, fn) {
  const client = await db.connect();
  try {
    await client.query("begin");
    if (userId) {
      await client.query("set local role authenticated");
      await client.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: userId, role: "authenticated" }),
      ]);
    } else {
      await client.query("set local role anon");
    }
    return await fn(client);
  } finally {
    await client.query("rollback");
    client.release();
  }
}

const count = async (c, sql, params = []) => Number((await c.query(sql, params)).rows[0].n);

before(async () => {
  const root = new pg.Client({ connectionString: adminUrl });
  await root.connect();
  await root.query(`drop database if exists ${testDb} with (force)`);
  await root.query(`create database ${testDb}`);
  await root.end();

  db = new pg.Pool({ connectionString: urlFor(testDb), max: 4 });
  await db.query(readFileSync(join(here, "supabase-shim.sql"), "utf8"));
  const migrations = readdirSync(join(supabaseDir, "migrations")).filter((f) => f.endsWith(".sql")).sort();
  for (const f of migrations) {
    await db.query(readFileSync(join(supabaseDir, "migrations", f), "utf8"));
  }
  for (const [key, email] of Object.entries(EMAILS)) {
    const { rows } = await db.query("insert into auth.users (email) values ($1) returning id", [email]);
    ids[key] = rows[0].id;
  }
  await db.query(readFileSync(join(supabaseDir, "seed.sql"), "utf8"));
  const t = await db.query("select id, profile_id from public.tecnicos");
  for (const row of t.rows) {
    if (row.profile_id === ids.tec1) ids.t1 = row.id;
    if (row.profile_id === ids.tec2) ids.t2 = row.id;
  }
  assert.ok(ids.t1 && ids.t2, "el seed debe enlazar los dos técnicos a sus usuarios");
});

after(async () => {
  await db?.end();
});

describe("sin sesión (anon)", () => {
  test("no puede leer ninguna tabla", async () => {
    for (const table of ["ordenes", "clientes", "campanas", "gastos", "tecnicos", "profiles", "orden_repuestos"]) {
      await assert.rejects(
        as(null, (c) => c.query(`select * from public.${table}`)),
        /permission denied/,
        `anon no debería poder leer ${table}`,
      );
    }
  });
});

describe("técnico: lectura", () => {
  test("solo ve sus propias órdenes", async () => {
    const totalT1 = await count(db, "select count(*) n from ordenes where tecnico_id = $1", [ids.t1]);
    assert.ok(totalT1 > 0);
    await as(ids.tec1, async (c) => {
      const { rows } = await c.query("select tecnico_id from ordenes");
      assert.equal(rows.length, totalT1);
      assert.ok(rows.every((r) => r.tecnico_id === ids.t1));
    });
  });

  test("no puede leer una orden de otro técnico aunque conozca el id", async () => {
    const { rows } = await db.query("select id from ordenes where tecnico_id = $1 limit 1", [ids.t2]);
    await as(ids.tec1, async (c) => {
      assert.equal(await count(c, "select count(*) n from ordenes where id = $1", [rows[0].id]), 0);
    });
  });

  test("no ve órdenes sin asignar (leads)", async () => {
    await as(ids.tec1, async (c) => {
      assert.equal(await count(c, "select count(*) n from ordenes where tecnico_id is null"), 0);
    });
  });

  test("solo ve los clientes de sus órdenes", async () => {
    const esperados = await count(db, "select count(distinct cliente_id) n from ordenes where tecnico_id = $1", [ids.t1]);
    await as(ids.tec1, async (c) => {
      assert.equal(await count(c, "select count(*) n from clientes"), esperados);
      const ajenos = await count(
        c,
        "select count(*) n from clientes cl where not exists (select 1 from ordenes o where o.cliente_id = cl.id and o.tecnico_id = $1)",
        [ids.t1],
      );
      assert.equal(ajenos, 0);
    });
  });

  test("no ve repuestos (ni sus costos) de órdenes de otro técnico", async () => {
    const ajenos = await count(
      db,
      "select count(*) n from orden_repuestos r join ordenes o on o.id = r.orden_id where o.tecnico_id = $1",
      [ids.t2],
    );
    assert.ok(ajenos > 0);
    await as(ids.tec1, async (c) => {
      assert.equal(
        await count(c, "select count(*) n from orden_repuestos r where r.orden_id in (select id from ordenes where tecnico_id <> $1 or tecnico_id is null)", [ids.t1]),
        0,
      );
      const { rows } = await db.query(
        "select r.id from orden_repuestos r join ordenes o on o.id = r.orden_id where o.tecnico_id = $1 limit 1",
        [ids.t2],
      );
      assert.equal(await count(c, "select count(*) n from orden_repuestos where id = $1", [rows[0].id]), 0);
    });
  });

  test("no ve campañas, gastos (finanzas) ni otros técnicos", async () => {
    await as(ids.tec1, async (c) => {
      assert.equal(await count(c, "select count(*) n from campanas"), 0);
      assert.equal(await count(c, "select count(*) n from gastos"), 0);
      const { rows } = await c.query("select id from tecnicos");
      assert.deepEqual(rows.map((r) => r.id), [ids.t1]);
    });
  });

  test("no ve la comisión de otro técnico", async () => {
    await as(ids.tec2, async (c) => {
      const { rows } = await c.query("select tecnico_id, comision_tecnico from ordenes where comision_tecnico is not null");
      assert.ok(rows.every((r) => r.tecnico_id === ids.t2));
      assert.equal(await count(c, "select count(*) n from tecnicos where id = $1", [ids.t1]), 0);
    });
  });

  test("solo ve su propio perfil", async () => {
    await as(ids.tec1, async (c) => {
      const { rows } = await c.query("select id from profiles");
      assert.deepEqual(rows.map((r) => r.id), [ids.tec1]);
    });
  });

  test("un usuario sin técnico asignado no ve nada", async () => {
    await as(ids.nuevo, async (c) => {
      assert.equal(await count(c, "select count(*) n from ordenes"), 0);
      assert.equal(await count(c, "select count(*) n from clientes"), 0);
      assert.equal(await count(c, "select count(*) n from configuracion_negocio"), 0);
    });
  });

  test("un técnico desactivado deja de ver sus órdenes", async () => {
    const client = await db.connect();
    try {
      await client.query("begin");
      await client.query("update tecnicos set activo = false where id = $1", [ids.t1]);
      await client.query("set local role authenticated");
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: ids.tec1 })]);
      assert.equal(await count(client, "select count(*) n from ordenes"), 0);
    } finally {
      await client.query("rollback");
      client.release();
    }
  });
});

describe("técnico: escritura", () => {
  const ordenDe = async (tecnico, etapa) =>
    (await db.query("select id from ordenes where tecnico_id = $1 and etapa = $2 limit 1", [tecnico, etapa])).rows[0].id;

  test("no puede modificar órdenes de otro técnico", async () => {
    const ajena = await ordenDe(ids.t2, "revisado");
    await as(ids.tec1, async (c) => {
      const r = await c.query("update ordenes set diagnostico = 'hackeado' where id = $1", [ajena]);
      assert.equal(r.rowCount, 0);
    });
  });

  test("orden de servicio: abonos con método y cédula del cliente solo en sus órdenes abiertas", async () => {
    const propia = await ordenDe(ids.t1, "revision_agendada");
    const ajena = await ordenDe(ids.t2, "revisado");
    await as(ids.tec1, async (c) => {
      await c.query("update ordenes set valor_mano_obra = 200000, etapa = 'reparacion_aprobada' where id = $1", [propia]);
      // El abono no se escribe a mano: solo con registros de pago.
      await c.query("update ordenes set abono = 999 where id = $1", [propia]);
      await c.query("insert into orden_pagos (orden_id, valor, metodo) values ($1, 50000, 'efectivo')", [propia]);
      await c.query("insert into orden_pagos (orden_id, valor, metodo) values ($1, 30000, 'nequi')", [propia]);
      const o = await c.query("select abono, total_cobrado from ordenes where id = $1", [propia]);
      assert.equal(o.rows[0].abono, 80000);
      assert.equal(await count(c, "select count(*) as n from orden_pagos where orden_id = $1", [propia]), 2);
      await c.query("select public.guardar_cedula_cliente($1, ' 1.144.555.666 ')", [propia]);
      const ced = await c.query("select cl.cedula from clientes cl join ordenes o on o.cliente_id = cl.id where o.id = $1", [propia]);
      assert.equal(ced.rows[0].cedula, "1.144.555.666");
    });
    await as(ids.tec1, async (c) => {
      await c.query("update ordenes set valor_mano_obra = 100000 where id = $1", [propia]);
      await assert.rejects(c.query("insert into orden_pagos (orden_id, valor, metodo) values ($1, 150000, 'efectivo')", [propia]), /pasa del total/);
    });
    await as(ids.tec1, async (c) => {
      await assert.rejects(c.query("insert into orden_pagos (orden_id, valor, metodo) values ($1, 1000, 'efectivo')", [ajena]), /No puedes modificar/);
    });
    await as(ids.tec1, async (c) => {
      await assert.rejects(c.query("select public.guardar_cedula_cliente($1, '123456')", [ajena]), /No puedes modificar/);
    });
    await as(ids.tec1, async (c) => {
      const r = await c.query("delete from orden_pagos where orden_id = $1", [propia]);
      assert.equal(r.rowCount, 0, "el técnico no borra abonos");
    });
    await as(null, async (c) => {
      await assert.rejects(c.query("select public.guardar_cedula_cliente($1, '123456')", [propia]), /permission denied/);
    });
  });

  test("el admin borra un abono y el total abonado se recalcula", async () => {
    const orden = await ordenDe(ids.t1, "revision_agendada");
    await as(ids.admin, async (c) => {
      await c.query("update ordenes set valor_mano_obra = 100000 where id = $1", [orden]);
      const p = await c.query("insert into orden_pagos (orden_id, valor, metodo) values ($1, 40000, 'transferencia') returning id", [orden]);
      await c.query("delete from orden_pagos where id = $1", [p.rows[0].id]);
      const o = await c.query("select abono from ordenes where id = $1", [orden]);
      assert.equal(o.rows[0].abono, 0);
    });
  });

  test("puede registrar diagnóstico y avanzar etapa en su orden", async () => {
    const propia = await ordenDe(ids.t1, "revision_agendada");
    await as(ids.tec1, async (c) => {
      const r = await c.query(
        "update ordenes set diagnostico = 'Motor ok, falla en sello', etapa = 'revisado' where id = $1 returning etapa",
        [propia],
      );
      assert.equal(r.rowCount, 1);
      assert.equal(r.rows[0].etapa, "revisado");
    });
  });

  test("no puede pasarse una orden a otro técnico, perderla ni cambiar el valor o la fecha de la revisión", async () => {
    const propia = await ordenDe(ids.t1, "terminado");
    for (const sql of [
      "update ordenes set tecnico_id = $2 where id = $1",
      "update ordenes set etapa = 'perdido' where id = $1",
      "update ordenes set valor_revision = 0 where id = $1",
      "update ordenes set reparacion_aceptada = false where id = $1",
      "update ordenes set fecha_revision = now() where id = $1",
    ]) {
      await assert.rejects(
        as(ids.tec1, (c) => c.query(sql, sql.includes("$2") ? [propia, ids.t2] : [propia])),
        /(técnico|row-level security)/,
        sql,
      );
    }
  });

  test("no puede modificar una orden ya cobrada", async () => {
    const cobrada = await ordenDe(ids.t1, "cobrado");
    await assert.rejects(
      as(ids.tec1, (c) => c.query("update ordenes set diagnostico = 'x' where id = $1", [cobrada])),
      /cerrada/,
    );
    await assert.rejects(
      as(ids.tec1, (c) =>
        c.query("insert into orden_repuestos (orden_id, descripcion, costo_negocio, precio_cliente) values ($1, 'x', 1, 1)", [cobrada]),
      ),
      /row-level security/,
    );
  });

  test("no puede agregar repuestos en órdenes de otro técnico", async () => {
    const ajena = await ordenDe(ids.t2, "reparacion_aprobada");
    await assert.rejects(
      as(ids.tec1, (c) =>
        c.query("insert into orden_repuestos (orden_id, descripcion, costo_negocio, precio_cliente) values ($1, 'x', 1, 1)", [ajena]),
      ),
      /row-level security/,
    );
  });

  test("agrega repuestos en su orden abierta y el total se recalcula", async () => {
    const propia = await ordenDe(ids.t1, "terminado");
    await as(ids.tec1, async (c) => {
      const antes = (await c.query("select total_cobrado, costo_repuestos from ordenes where id = $1", [propia])).rows[0];
      await c.query(
        "insert into orden_repuestos (orden_id, descripcion, costo_negocio, precio_cliente, cantidad) values ($1, 'Filtro', 5000, 10000, 2)",
        [propia],
      );
      const despues = (await c.query("select total_cobrado, costo_repuestos from ordenes where id = $1", [propia])).rows[0];
      assert.equal(despues.total_cobrado - antes.total_cobrado, 20000);
      assert.equal(despues.costo_repuestos - antes.costo_repuestos, 10000);
    });
  });

  test("no puede crear clientes, órdenes, campañas ni gastos", async () => {
    const cliente = (await db.query("select id from clientes limit 1")).rows[0].id;
    for (const [sql, params] of [
      ["insert into clientes (nombre, telefono_whatsapp) values ('X', '3009998877')", []],
      ["insert into ordenes (cliente_id, equipo_o_problema, tecnico_id) values ($1, 'x', $2)", [cliente, ids.t1]],
      ["insert into campanas (nombre) values ('x')", []],
      ["insert into gastos (categoria, valor) values ('otros', 1)", []],
    ]) {
      await assert.rejects(as(ids.tec1, (c) => c.query(sql, params)), /row-level security/, sql);
    }
  });

  test("no puede volverse admin", async () => {
    await as(ids.tec1, async (c) => {
      const r = await c.query("update profiles set rol = 'admin' where id = $1", [ids.tec1]);
      assert.equal(r.rowCount, 0);
    });
    const rol = (await db.query("select rol from profiles where id = $1", [ids.tec1])).rows[0].rol;
    assert.equal(rol, "tecnico");
  });

  test("fotos: solo sube a la carpeta de sus órdenes abiertas", async () => {
    const propia = await ordenDe(ids.t1, "terminado");
    const ajena = await ordenDe(ids.t2, "reparacion_aprobada");
    await as(ids.tec1, async (c) => {
      const r = await c.query("insert into storage.objects (bucket_id, name) values ('orden-fotos', $1)", [`${propia}/foto.jpg`]);
      assert.equal(r.rowCount, 1);
    });
    await assert.rejects(
      as(ids.tec1, (c) => c.query("insert into storage.objects (bucket_id, name) values ('orden-fotos', $1)", [`${ajena}/foto.jpg`])),
      /row-level security/,
    );
    await assert.rejects(
      as(ids.tec1, (c) => c.query("insert into storage.objects (bucket_id, name) values ('orden-fotos', 'sin-carpeta.jpg')")),
      /row-level security/,
    );
  });
});

describe("técnico: cobro", () => {
  const terminadaT1 = async () =>
    (await db.query("select id from ordenes where tecnico_id = $1 and etapa = 'terminado' limit 1", [ids.t1])).rows[0].id;

  test("no puede cobrar sin método de pago", async () => {
    const id = await terminadaT1();
    await assert.rejects(
      as(ids.tec1, (c) => c.query("update ordenes set etapa = 'cobrado' where id = $1", [id])),
      /método de pago/,
    );
  });

  test("por transferencia, Nequi o Daviplata exige la captura del comprobante", async () => {
    const id = await terminadaT1();
    for (const metodo of ["transferencia", "nequi", "daviplata"]) {
      await assert.rejects(
        as(ids.tec1, (c) => c.query("update ordenes set etapa = 'cobrado', metodo_pago = $2 where id = $1", [id, metodo])),
        /captura del comprobante/,
        metodo,
      );
    }
  });

  test("la captura debe estar en la carpeta de la orden", async () => {
    const id = await terminadaT1();
    const otra = (await db.query("select id from ordenes where id <> $1 limit 1", [id])).rows[0].id;
    await assert.rejects(
      as(ids.tec1, (c) =>
        c.query("update ordenes set etapa = 'cobrado', metodo_pago = 'transferencia', comprobante_pago_path = $2 where id = $1", [
          id,
          `${otra}/pago.jpg`,
        ]),
      ),
      /comprobante_en_carpeta_de_orden/,
    );
  });

  test("cobra por transferencia con captura y se congela su comisión", async () => {
    const id = await terminadaT1();
    await as(ids.tec1, async (c) => {
      const r = await c.query(
        "update ordenes set etapa = 'cobrado', metodo_pago = 'transferencia', comprobante_pago_path = $2 where id = $1 returning comision_tecnico, fecha_cobro, valor_mano_obra",
        [id, `${id}/pago-123.jpg`],
      );
      assert.equal(r.rowCount, 1);
      assert.ok(r.rows[0].fecha_cobro);
      assert.equal(r.rows[0].comision_tecnico, Math.round(r.rows[0].valor_mano_obra * 0.3));
      // Ya cobrada: el técnico no la puede volver a tocar
      await assert.rejects(c.query("update ordenes set metodo_pago = 'efectivo' where id = $1", [id]), /cerrada/);
    });
  });

  test("en efectivo no necesita captura", async () => {
    const id = await terminadaT1();
    await as(ids.tec1, async (c) => {
      const r = await c.query("update ordenes set etapa = 'cobrado', metodo_pago = 'efectivo' where id = $1", [id]);
      assert.equal(r.rowCount, 1);
    });
  });

  test("si se cobra con mano de obra, hubo reparación y la revisión no se cobra", async () => {
    const id = (await db.query("select id from ordenes where tecnico_id = $1 and etapa = 'revisado' limit 1", [ids.t2])).rows[0].id;
    await as(ids.tec2, async (c) => {
      await c.query("update ordenes set valor_mano_obra = 150000 where id = $1", [id]);
      const r = await c.query(
        "update ordenes set etapa = 'cobrado', metodo_pago = 'efectivo' where id = $1 returning total_cobrado, valor_revision_cobrado, reparacion_aceptada",
        [id],
      );
      assert.equal(r.rows[0].reparacion_aceptada, true);
      assert.equal(r.rows[0].valor_revision_cobrado, 0);
      assert.equal(r.rows[0].total_cobrado, 150000);
    });
  });

  test("comisión fija también cuando solo se cobra la revisión", async () => {
    const id = (await db.query("select id from ordenes where tecnico_id = $1 and etapa = 'revisado' limit 1", [ids.t2])).rows[0].id;
    await as(ids.tec2, async (c) => {
      const r = await c.query(
        "update ordenes set etapa = 'cobrado', metodo_pago = 'efectivo' where id = $1 returning total_cobrado, comision_tecnico",
        [id],
      );
      assert.equal(r.rows[0].total_cobrado, 30000);
      assert.equal(r.rows[0].comision_tecnico, 25000);
    });
  });
});

describe("registro rápido de lead", () => {
  const campana = async () => (await db.query("select id from campanas order by nombre limit 1")).rows[0].id;

  test("el admin crea cliente y orden en un paso", async () => {
    const camp = await campana();
    await as(ids.admin, async (c) => {
      const { rows } = await c.query("select * from crear_lead('Nuevo Cliente', '311 222 3344', $1, 'nevera', 'No enfría')", [camp]);
      assert.equal(rows[0].cliente_existia, false);
      const o = (await c.query("select etapa, campana_id, valor_revision from ordenes where id = $1", [rows[0].orden_id])).rows[0];
      assert.equal(o.etapa, "lead_nuevo");
      assert.equal(o.campana_id, camp);
      assert.equal(o.valor_revision, 30000);
      const cl = (await c.query("select telefono_whatsapp from clientes where id = $1", [rows[0].cliente_id])).rows[0];
      assert.equal(cl.telefono_whatsapp, "573112223344");
    });
  });

  test("si el teléfono ya existe, reutiliza el cliente", async () => {
    const camp = await campana();
    const existente = (await db.query("select id from clientes where telefono_whatsapp = '573000000001'")).rows[0].id;
    await as(ids.admin, async (c) => {
      const { rows } = await c.query("select * from crear_lead('María F.', '+57 300 000 0001', $1, 'lavadora', 'Otra falla')", [camp]);
      assert.equal(rows[0].cliente_existia, true);
      assert.equal(rows[0].cliente_id, existente);
    });
  });

  test("un técnico no puede registrar leads", async () => {
    const camp = await campana();
    await assert.rejects(
      as(ids.tec1, (c) => c.query("select * from crear_lead('X', '3110000000', $1, 'nevera', 'x')", [camp])),
      /Solo un administrador/,
    );
  });

  test("valida teléfono y datos obligatorios", async () => {
    await assert.rejects(as(ids.admin, (c) => c.query("select * from crear_lead('X', '12', null, 'nevera', 'x')")), /teléfono/);
    await assert.rejects(as(ids.admin, (c) => c.query("select * from crear_lead('', '3110000000', null, 'nevera', 'x')")), /nombre/);
  });
});

describe("usuarios y técnicos", () => {
  test("el perfil guarda el correo del usuario", async () => {
    const { rows } = await db.query("select email from profiles where id = $1", [ids.tec1]);
    assert.equal(rows[0].email, EMAILS.tec1);
  });

  test("el admin no puede quitarse el rol de admin ni desactivarse", async () => {
    await assert.rejects(
      as(ids.admin, (c) => c.query("update profiles set rol = 'tecnico' where id = $1", [ids.admin])),
      /propio rol/,
    );
    await assert.rejects(
      as(ids.admin, (c) => c.query("update profiles set activo = false where id = $1", [ids.admin])),
      /propio rol/,
    );
  });

  test("el admin puede enlazar un usuario nuevo a un técnico", async () => {
    await as(ids.admin, async (c) => {
      const t = await c.query("insert into tecnicos (nombre, tipo_comision, valor_comision, profile_id) values ('Nuevo', 'valor_fijo', 20000, $1) returning id", [ids.nuevo]);
      assert.equal(t.rowCount, 1);
    });
  });
});

describe("finanzas", () => {
  const rango = async () => {
    const { rows } = await db.query(
      "select (date_trunc('month', now() at time zone 'America/Bogota') - interval '1 month')::date desde, (now() at time zone 'America/Bogota')::date hasta",
    );
    return [rows[0].desde, rows[0].hasta];
  };

  test("el resumen cuadra con las órdenes y los gastos", async () => {
    const [desde, hasta] = await rango();
    await as(ids.admin, async (c) => {
      const r = (await c.query("select * from resumen_financiero($1, $2)", [desde, hasta])).rows[0];
      const esperado = (
        await c.query(
          `select coalesce(sum(total_cobrado),0)::bigint i, coalesce(sum(costo_repuestos),0)::bigint r, coalesce(sum(comision_tecnico),0)::bigint co
           from ordenes where etapa='cobrado' and (fecha_cobro at time zone 'America/Bogota')::date between $1 and $2`,
          [desde, hasta],
        )
      ).rows[0];
      const gastos = (
        await c.query(
          "select coalesce(sum(valor) filter (where categoria='pauta'),0)::bigint p, coalesce(sum(valor) filter (where categoria<>'pauta'),0)::bigint o from gastos where fecha between $1 and $2",
          [desde, hasta],
        )
      ).rows[0];
      // Seed: cobradas 180.000 (con reparación) + 30.000 (solo revisión)
      assert.equal(Number(r.ingresos), 210000);
      assert.equal(r.ingresos, esperado.i);
      assert.equal(r.costo_repuestos, esperado.r);
      assert.equal(r.comisiones, esperado.co);
      assert.equal(Number(r.comisiones), 30000 + 25000);
      assert.equal(r.pauta, gastos.p);
      assert.equal(r.otros_gastos, gastos.o);
      assert.equal(
        Number(r.utilidad_neta),
        Number(r.ingresos) - Number(r.costo_repuestos) - Number(r.comisiones) - Number(r.pauta) - Number(r.otros_gastos),
      );
    });
  });

  test("por campaña: leads, cobradas, ingresos y pauta", async () => {
    const [desde, hasta] = await rango();
    await as(ids.admin, async (c) => {
      const filas = (await c.query("select * from finanzas_por_campana($1, $2)", [desde, hasta])).rows;
      const lav = filas.find((f) => f.nombre === "Lavadoras a domicilio");
      assert.ok(lav);
      assert.equal(Number(lav.pauta), 350000);
      const totalLeads = filas.reduce((s, f) => s + f.leads, 0);
      assert.equal(
        totalLeads,
        await count(c, "select count(*) n from clientes where (created_at at time zone 'America/Bogota')::date between $1 and $2", [desde, hasta]),
        "los leads son los contactos nuevos",
      );
      const totalIngresos = filas.reduce((s, f) => s + Number(f.ingresos), 0);
      assert.equal(totalIngresos, 210000);
    });
  });

  test("un técnico no puede ver las finanzas", async () => {
    const [desde, hasta] = await rango();
    await assert.rejects(as(ids.tec1, (c) => c.query("select * from resumen_financiero($1, $2)", [desde, hasta])), /administrador/);
    await assert.rejects(as(ids.tec1, (c) => c.query("select * from finanzas_por_campana($1, $2)", [desde, hasta])), /administrador/);
  });
});

describe("meta ads", () => {
  // Campaña "WA | Mix" con un conjunto y dos anuncios; otra campaña con el mismo nombre que una de la app.
  const fila = (ad, adset, campaign, campaign_name, fecha, valor) => ({
    campaign_id: campaign, campaign_name, adset_id: adset, adset_name: `Conjunto ${adset}`, ad_id: ad, ad_name: `Anuncio ${ad}`, fecha, valor,
    impresiones: 1000, clics: 30, conversaciones: 3,
  });
  const datos = (v1 = 10000) =>
    JSON.stringify([
      fila("ad-lav", "set-1", "cmp-mix", "WA | Mix", "2026-12-05", v1),
      fila("ad-nev", "set-1", "cmp-mix", "WA | Mix", "2026-12-05", 20000.4),
      fila("ad-nev", "set-1", "cmp-mix", "WA | Mix", "2026-12-06", 5000),
      fila("ad-x", "set-2", "cmp-nev", "Nevera que no enfría", "2026-12-06", 7000),
    ]);
  const sync = (c, d = datos()) => c.query("select * from registrar_gasto_meta($1::jsonb, '2026-12-01', '2026-12-06')", [d]);
  const pautaDe = (c, nombre) =>
    c.query("select coalesce(sum(g.valor),0)::int v from gastos g join campanas c on c.id = g.campana_id where g.origen='meta_api' and c.nombre = $1", [nombre]).then((r) => r.rows[0].v);
  const sinVincular = (c) => c.query("select coalesce(sum(valor),0)::int v from gastos where origen='meta_api' and campana_id is null").then((r) => r.rows[0].v);

  test("sincroniza por anuncio: vincula por nombre igual y crea solas las campañas nuevas", async () => {
    await as(ids.admin, async (c) => {
      const antes = await count(c, "select count(*) n from campanas");
      const r = (await sync(c)).rows[0];
      assert.equal(r.filas, 4);
      assert.equal(r.campanas_nuevas, 1);
      assert.equal(await count(c, "select count(*) n from campanas"), antes + 1);
      assert.equal(await count(c, "select count(*) n from campanas where nombre = 'WA | Mix' and meta_campaign_id = 'cmp-mix'"), 1);
      assert.equal(await pautaDe(c, "Nevera que no enfría"), 7000);
      assert.equal(await pautaDe(c, "WA | Mix"), 10000 + 20000 + 5000);
      assert.equal(await sinVincular(c), 0);
      // Repetir no duplica
      const r2 = (await sync(c)).rows[0];
      assert.equal(r2.campanas_nuevas, 0);
      assert.equal(await pautaDe(c, "WA | Mix"), 35000);
      assert.equal(await count(c, "select count(*) n from meta_gasto_anuncio"), 4);
      // Si el admin la desvincula a propósito, no se vuelve a crear ni a vincular
      await c.query("select vincular_meta('campaign', 'cmp-mix', null)");
      await sync(c);
      assert.equal(await sinVincular(c), 35000);
      assert.equal(await count(c, "select count(*) n from campanas where nombre = 'WA | Mix'"), 1);
    });
  });

  test("campanas_diario: un dato por día con lo de Meta y las órdenes de campañas Meta", async () => {
    await as(ids.admin, async (c) => {
      await sync(c);
      const dias = (await c.query("select * from campanas_diario('2026-12-04', '2026-12-07')")).rows;
      assert.equal(dias.length, 4, "incluye los días sin datos");
      const d5 = dias.find((d) => d.fecha.toISOString().startsWith("2026-12-05"));
      const d6 = dias.find((d) => d.fecha.toISOString().startsWith("2026-12-06"));
      assert.equal(Number(d5.inversion), 30000);
      assert.equal(Number(d6.inversion), 12000);
      assert.equal(Number(d5.impresiones), 2000);
      assert.equal(Number(d5.conversaciones), 6);
      assert.equal(Number(dias[0].inversion), 0);

      // Leads (contactos), revisiones y ventas: solo de campañas Meta, en hora de Colombia
      const total = (q) => c.query(q).then((r) => r.rows.reduce((t, f) => t + Number(Object.values(f)[0]), 0));
      const esperadoLeads = await total(`select count(*) from clientes cl join campanas ca on ca.id = cl.campana_id
        where ca.plataforma = 'meta' and (cl.created_at at time zone 'America/Bogota')::date between '2026-11-01' and '2026-12-31'`);
      const mes = (await c.query("select * from campanas_diario('2026-11-01', '2026-12-31')")).rows;
      assert.equal(mes.reduce((t, d) => t + d.leads, 0), esperadoLeads);
      const esperadoRev = await total(`select count(*) from ordenes o join campanas ca on ca.id = o.campana_id
        where ca.plataforma = 'meta' and o.etapa <> 'perdido' and o.fecha_revision is not null
          and (o.fecha_revision at time zone 'America/Bogota')::date between '2026-11-01' and '2026-12-31'`);
      assert.equal(mes.reduce((t, d) => t + d.revisiones, 0), esperadoRev);
    });
    await assert.rejects(as(ids.tec1, (c) => c.query("select * from campanas_diario('2026-12-01', '2026-12-06')")), /administrador/);
    await assert.rejects(as(ids.admin, (c) => c.query("select * from campanas_diario('2026-12-06', '2026-12-01')")), /inválido/);
    await as(ids.tec1, async (c) => {
      assert.equal((await c.query("select campanas_primer_dia() d")).rows[0].d, null);
    });
  });

  test("vincular: el anuncio gana sobre el conjunto y la campaña", async () => {
    await as(ids.admin, async (c) => {
      await sync(c);
      await c.query("select vincular_meta('campaign', 'cmp-mix', (select id from campanas where nombre = 'Lavadoras a domicilio'))");
      assert.equal(await sinVincular(c), 0);
      const lavAntes = await pautaDe(c, "Lavadoras a domicilio");
      await c.query("select vincular_meta('ad', 'ad-nev', (select id from campanas where nombre = 'Nevera que no enfría'))");
      assert.equal(await pautaDe(c, "Nevera que no enfría"), 7000 + 20000 + 5000);
      assert.equal(await pautaDe(c, "Lavadoras a domicilio"), lavAntes - 25000);
      const porAnuncio = (await c.query("select * from meta_por_nivel('2026-12-01', '2026-12-06', 'ad')")).rows;
      const nev = porAnuncio.find((f) => f.meta_id === "ad-nev");
      assert.equal(Number(nev.inversion), 25000);
      assert.equal(nev.dias, 2);
      assert.ok(nev.campana_id);
      assert.ok(porAnuncio.find((f) => f.meta_id === "ad-lav").campana_heredada_id);
      // Desvincular el anuncio devuelve su gasto a la campaña
      await c.query("select vincular_meta('ad', 'ad-nev', null)");
      assert.equal(await pautaDe(c, "Nevera que no enfría"), 7000);
      // Un gasto que baja a 0 deja de contar al volver a sincronizar
      await sync(c, datos(0));
      assert.equal(await count(c, "select count(*) n from meta_gasto_anuncio where ad_id = 'ad-lav' and valor > 0"), 0);
    });
  });

  test("métricas: conversaciones por nivel y por campaña de la app, y alcance del mes", async () => {
    await as(ids.admin, async (c) => {
      await sync(c);
      await c.query("select registrar_alcance_meta($1::jsonb)", [
        JSON.stringify([{ mes: "2026-12", nivel: "campaign", meta_id: "cmp-mix", alcance: 4321 }]),
      ]);
      const camp = (await c.query("select * from meta_por_nivel('2026-12-01', '2026-12-31', 'campaign')")).rows;
      const mix = camp.find((f) => f.meta_id === "cmp-mix");
      assert.equal(Number(mix.conversaciones), 9);
      assert.equal(Number(mix.clics), 90);
      assert.equal(Number(mix.impresiones), 3000);
      assert.equal(mix.alcance, 4321);
      // Fuera de un mes completo no hay alcance
      const parcial = (await c.query("select * from meta_por_nivel('2026-12-01', '2026-12-06', 'campaign')")).rows;
      assert.equal(parcial.find((f) => f.meta_id === "cmp-mix").alcance, null);
      // Conversaciones llegan a la campaña de la app vinculada
      const fin = (await c.query("select * from finanzas_por_campana('2026-12-01', '2026-12-31')")).rows;
      assert.equal(Number(fin.find((f) => f.nombre === "Nevera que no enfría").conversaciones), 3);
      assert.equal(Number(fin.find((f) => f.nombre === "WA | Mix").conversaciones), 9);
    });
    await assert.rejects(as(ids.tec1, (c) => c.query("select registrar_alcance_meta('[]'::jsonb)")), /administrador/);
  });

  test("el servidor (llave secreta) puede sincronizar", async () => {
    const client = await db.connect();
    try {
      await client.query("begin");
      await client.query("set local role service_role");
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "service_role" })]);
      const r = (await client.query("select * from registrar_gasto_meta($1::jsonb, '2026-12-01', '2026-12-06', 'automatica')", [datos()])).rows[0];
      assert.equal(r.filas, 4);
      await client.query("select registrar_error_meta('Token vencido', 'automatica')");
    } finally {
      await client.query("rollback");
      client.release();
    }
  });

  test("ni técnicos ni anónimos pueden sincronizar, vincular ni ver Meta", async () => {
    await assert.rejects(as(ids.tec1, (c) => sync(c)), /administrador/);
    await assert.rejects(as(ids.tec1, (c) => c.query("select registrar_error_meta('x')")), /administrador/);
    await assert.rejects(as(ids.tec1, (c) => c.query("select vincular_meta('ad', 'x', null)")), /administrador/);
    await assert.rejects(as(ids.tec1, (c) => c.query("select * from meta_por_nivel('2026-12-01', '2026-12-06', 'ad')")), /administrador/);
    await assert.rejects(as(null, (c) => sync(c)), /permission denied/);
    await as(ids.tec1, async (c) => {
      assert.equal(await count(c, "select count(*) n from sincronizaciones_meta"), 0);
      assert.equal(await count(c, "select count(*) n from meta_gasto_anuncio"), 0);
      assert.equal(await count(c, "select count(*) n from campana_meta"), 0);
    });
  });
});

describe("admin", () => {
  test("ve todo", async () => {
    const total = await count(db, "select count(*) n from ordenes");
    await as(ids.admin, async (c) => {
      assert.equal(await count(c, "select count(*) n from ordenes"), total);
      assert.equal(await count(c, "select count(*) n from campanas"), 3);
      assert.equal(await count(c, "select count(*) n from tecnicos"), 2);
      assert.ok((await count(c, "select count(*) n from gastos")) > 0);
      assert.equal(await count(c, "select count(*) n from profiles"), Object.keys(EMAILS).length);
    });
  });

  test("puede cobrar una orden", async () => {
    const terminada = (await db.query("select id from ordenes where tecnico_id = $1 and etapa = 'terminado' limit 1", [ids.t1])).rows[0].id;
    await as(ids.admin, async (c) => {
      const r = await c.query("update ordenes set etapa = 'cobrado', metodo_pago = 'efectivo' where id = $1 returning fecha_cobro", [terminada]);
      assert.ok(r.rows[0].fecha_cobro);
    });
  });
});

describe("reglas de negocio", () => {
  test("con reparación: la revisión no se cobra y la comisión (30% de mano de obra) queda congelada", async () => {
    // Orden 9 del seed: mano de obra 100.000, repuestos 30.000 + 2 × 25.000
    const o = (await db.query("select * from ordenes where tecnico_id = $1 and etapa = 'cobrado'", [ids.t1])).rows[0];
    assert.equal(o.reparacion_aceptada, true);
    assert.equal(o.valor_revision_cobrado, 0);
    assert.equal(o.total_repuestos_cliente, 80000);
    assert.equal(o.costo_repuestos, 39000);
    assert.equal(o.total_cobrado, 180000);
    assert.equal(o.comision_tecnico, 30000);

    const client = await db.connect();
    try {
      await client.query("begin");
      await client.query("update tecnicos set valor_comision = 50 where id = $1", [ids.t1]);
      await client.query("update ordenes set descripcion_trabajo = 'editada' where id = $1", [o.id]);
      const despues = (await client.query("select comision_tecnico from ordenes where id = $1", [o.id])).rows[0];
      assert.equal(despues.comision_tecnico, 30000, "la comisión no debe cambiar después de cobrada");
    } finally {
      await client.query("rollback");
      client.release();
    }
  });

  test("sin reparación: se cobra solo la revisión (30.000)", async () => {
    const o = (await db.query("select * from ordenes where tecnico_id = $1 and etapa = 'cobrado'", [ids.t2])).rows[0];
    assert.equal(o.reparacion_aceptada, false);
    assert.equal(o.valor_revision_cobrado, 30000);
    assert.equal(o.total_cobrado, 30000);
    assert.equal(o.comision_tecnico, 25000); // valor fijo por orden
  });

  test("aprobar la reparación quita el cobro de la revisión", async () => {
    const o = (await db.query("select id from ordenes where tecnico_id = $1 and etapa = 'cotizado' limit 1", [ids.t1])).rows[0];
    await as(ids.tec1, async (c) => {
      const antes = (await c.query("select total_cobrado from ordenes where id = $1", [o.id])).rows[0].total_cobrado;
      assert.equal(antes, 30000 + 120000 + 250000);
      const r = await c.query("update ordenes set etapa = 'reparacion_aprobada' where id = $1 returning total_cobrado, valor_revision_cobrado", [o.id]);
      assert.equal(r.rows[0].valor_revision_cobrado, 0);
      assert.equal(r.rows[0].total_cobrado, 120000 + 250000);
    });
  });

  test("los teléfonos se normalizan y no se duplican clientes", async () => {
    const { rows } = await db.query("select telefono_whatsapp from clientes where nombre = 'Paola Andrea Gómez'");
    assert.equal(rows[0].telefono_whatsapp, "573000000005");
    await assert.rejects(
      as(ids.admin, (c) => c.query("insert into clientes (nombre, telefono_whatsapp) values ('Duplicado', '+57 (300) 000-0001')")),
      /duplicate key|clientes_telefono_whatsapp_key/,
    );
  });
});

describe("WhatsApp", () => {
  /** Igual que as(), pero como el webhook (llave secreta de Supabase). */
  async function comoServidor(fn) {
    const client = await db.connect();
    try {
      await client.query("begin");
      await client.query("set local role service_role");
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "service_role" })]);
      return await fn(client);
    } finally {
      await client.query("rollback");
      client.release();
    }
  }
  const registrar = (c, p) =>
    c.query(
      `select public.wa_registrar_mensaje(p_telefono => $1, p_wamid => $2, p_direccion => $3, p_enviado_at => $4,
         p_texto => $5, p_estado => $6, p_nombre => $7, p_anuncio_id => $8) as id`,
      [p.tel, p.wamid, p.dir ?? "entrante", p.at ?? new Date().toISOString(), p.texto ?? null, p.estado ?? null, p.nombre ?? null, p.anuncio ?? null],
    );

  test("el webhook guarda el chat, lo une con el cliente y cuenta no leídos", async () => {
    await comoServidor(async (c) => {
      const { rows } = await registrar(c, { tel: "+57 300 000 0005", wamid: "wamid.1", texto: "Hola", nombre: "Paola" });
      await registrar(c, { tel: "3000000005", wamid: "wamid.2", texto: "¿Me ayudan?" });
      await registrar(c, { tel: "3000000005", wamid: "wamid.2", texto: "¿Me ayudan?" }); // repetido
      const conv = (await c.query("select * from wa_conversaciones where id = $1", [rows[0].id])).rows[0];
      assert.equal(conv.telefono, "573000000005");
      assert.equal(conv.no_leidos, 2);
      assert.equal(conv.ultimo_texto, "¿Me ayudan?");
      assert.ok(conv.cliente_id, "debe quedar unido al cliente con ese teléfono");
      assert.equal(await count(c, "select count(*) n from wa_mensajes where conversacion_id = $1", [rows[0].id]), 2);
      // Responder pone los no leídos en cero.
      await registrar(c, { tel: "3000000005", wamid: "wamid.3", dir: "saliente", texto: "Claro" });
      assert.equal((await c.query("select no_leidos from wa_conversaciones where id = $1", [rows[0].id])).rows[0].no_leidos, 0);
    });
  });

  test("el estado de un mensaje enviado no retrocede", async () => {
    await comoServidor(async (c) => {
      await registrar(c, { tel: "3000000099", wamid: "wamid.s", dir: "saliente", estado: "enviado", texto: "Hola" });
      await registrar(c, { tel: "3000000099", wamid: "wamid.s", dir: "saliente", estado: "leido" });
      await registrar(c, { tel: "3000000099", wamid: "wamid.s", dir: "saliente", estado: "entregado" });
      const m = (await c.query("select estado, texto from wa_mensajes where wamid = 'wamid.s'")).rows[0];
      assert.equal(m.estado, "leido");
      assert.equal(m.texto, "Hola");
    });
  });

  test("un chat de un número nuevo crea el contacto, sin orden", async () => {
    await comoServidor(async (c) => {
      await registrar(c, { tel: "3110000000", wamid: "wamid.n", texto: "Mi nevera no enfría" });
      await registrar(c, { tel: "3110000000", wamid: "wamid.n2", texto: "¿Me ayudan?" });
      const conv = (await c.query("select cliente_id from wa_conversaciones where telefono = '573110000000'")).rows[0];
      assert.ok(conv.cliente_id, "se creó el contacto");
      assert.equal((await c.query("select count(*)::int n from clientes where telefono_whatsapp = '573110000000'")).rows[0].n, 1);
      assert.equal((await c.query("select count(*)::int n from ordenes where cliente_id = $1", [conv.cliente_id])).rows[0].n, 0, "la orden nace al agendar");
    });
  });

  test("traer el historial crea el contacto con la fecha del primer mensaje", async () => {
    await comoServidor(async (c) => {
      const msgs = [
        { telefono: "3110000009", wamid: "hh2", direccion: "entrante", enviado_at: "2026-12-02T10:00:00Z", texto: "¿Sigue en pie?" },
        { telefono: "3110000009", wamid: "hh1", direccion: "entrante", enviado_at: "2026-12-01T10:00:00Z", texto: "Mi lavadora no centrifuga" },
      ];
      await c.query("select public.wa_importar_historial($1::jsonb)", [JSON.stringify(msgs)]);
      const cl = (await c.query("select c.id, c.created_at from clientes c where telefono_whatsapp = '573110000009'")).rows[0];
      assert.ok(cl);
      assert.equal(new Date(cl.created_at).toISOString(), "2026-12-01T10:00:00.000Z");
      assert.equal((await c.query("select count(*)::int n from ordenes where cliente_id = $1", [cl.id])).rows[0].n, 0);
    });
  });

  test("un chat de un contacto que ya existe se une a él", async () => {
    await comoServidor(async (c) => {
      const cl = (await c.query("insert into clientes (nombre, telefono_whatsapp) values ('Con orden', '3110000001') returning id")).rows[0].id;
      await registrar(c, { tel: "3110000001", wamid: "wamid.o", texto: "¿A qué hora vienen?" });
      const conv = (await c.query("select cliente_id from wa_conversaciones where telefono = '573110000001'")).rows[0];
      assert.equal(conv.cliente_id, cl);
    });
  });

  test("desde el chat se crea la orden de revisión o de reparación", async () => {
    await comoServidor(async (c) => {
      await registrar(c, { tel: "3110000044", wamid: "wamid.or", texto: "Mi lavadora bota agua" });
      const conv = (await c.query("select id from wa_conversaciones where telefono = '573110000044'")).rows[0].id;
      await c.query("set local role authenticated");
      await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: ids.tec1, role: "authenticated" })]);
      await c.query("savepoint s");
      await assert.rejects(
        c.query("select public.crear_orden_desde_chat($1, 'revision', 'lavadora', 'x', now())", [conv]),
        /administrador/,
      );
      await c.query("rollback to savepoint s");
      await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: ids.admin, role: "authenticated" })]);
      await c.query("savepoint s2");
      await assert.rejects(
        c.query("select public.crear_orden_desde_chat($1, 'revision', 'lavadora', 'x')", [conv]),
        /fecha/,
      );
      await c.query("rollback to savepoint s2");
      const rev = (await c.query(
        "select public.crear_orden_desde_chat($1, 'revision', 'lavadora', 'Bota agua', '2026-12-20 15:00-05', $2, 'Ciudad Jardín', 'Cra 100 # 5-10') id",
        [conv, ids.t1],
      )).rows[0].id;
      const o = (await c.query("select etapa, fecha_revision, tecnico_id, cliente_id from ordenes where id = $1", [rev])).rows[0];
      assert.equal(o.etapa, "revision_agendada");
      assert.equal(o.tecnico_id, ids.t1);
      assert.equal(new Date(o.fecha_revision).toISOString(), "2026-12-20T20:00:00.000Z");
      const cl = (await c.query("select barrio, direccion from clientes where id = $1", [o.cliente_id])).rows[0];
      assert.equal(cl.barrio, "Ciudad Jardín");
      const rep = (await c.query("select public.crear_orden_desde_chat($1, 'reparacion', 'nevera', '') id", [conv])).rows[0].id;
      const r = (await c.query("select etapa, reparacion_aceptada, cliente_id, equipo_o_problema from ordenes where id = $1", [rep])).rows[0];
      assert.equal(r.equipo_o_problema, "Nevera", "sin nota queda el equipo; el técnico anota el diagnóstico");
      assert.equal(r.etapa, "reparacion_aprobada");
      assert.equal(r.reparacion_aceptada, true);
      assert.equal(r.cliente_id, o.cliente_id, "las dos órdenes son del mismo contacto");
    });
  });

  test("el técnico no ve los chats ni puede registrar mensajes", async () => {
    await comoServidor((c) => registrar(c, { tel: "3000000077", wamid: "wamid.t", texto: "x" }));
    await as(ids.tec1, async (c) => {
      assert.equal(await count(c, "select count(*) n from wa_conversaciones"), 0);
      assert.equal(await count(c, "select count(*) n from wa_mensajes"), 0);
      await assert.rejects(registrar(c, { tel: "3000000077", wamid: "wamid.t2", texto: "x" }), /No autorizado/);
    });
    await assert.rejects(as(null, (c) => c.query("select * from wa_mensajes")), /permission denied/);
  });

  test("el admin ve los chats y puede enviar", async () => {
    await as(ids.admin, async (c) => {
      const { rows } = await registrar(c, { tel: "3000000066", wamid: "wamid.a", dir: "saliente", texto: "Hola desde el CRM" });
      assert.equal(await count(c, "select count(*) n from wa_conversaciones where id = $1", [rows[0].id]), 1);
      await c.query("update wa_conversaciones set no_leidos = 0 where id = $1", [rows[0].id]);
      await assert.rejects(c.query("update wa_conversaciones set telefono = '1234567' where id = $1", [rows[0].id]), /permission denied/);
    });
  });
});

describe("WhatsApp: clientes con nombre de usuario", () => {
  test("un chat sin número visible se guarda por usuario y luego se une al número", async () => {
    const client = await db.connect();
    try {
      await client.query("begin");
      await client.query("set local role service_role");
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "service_role" })]);
      const reg = (tel, wamid, uid) =>
        client.query(
          "select public.wa_registrar_mensaje(p_telefono => $1, p_wamid => $2, p_direccion => 'entrante', p_enviado_at => now(), p_texto => 'Hola', p_usuario_id => $3, p_usuario => 'salvaje374') as id",
          [tel, wamid, uid],
        );
      const a = (await reg(null, "wamid.u1", "CO.123")).rows[0].id;
      const b = (await reg("3150000000", "wamid.u2", "CO.123")).rows[0].id;
      assert.equal(a, b, "debe ser el mismo chat");
      const conv = (await client.query("select telefono, usuario, no_leidos from wa_conversaciones where id = $1", [a])).rows[0];
      assert.equal(conv.telefono, "573150000000");
      assert.equal(conv.usuario, "salvaje374");
      assert.equal(conv.no_leidos, 2);
      await assert.rejects(reg(null, "wamid.u3", null), /Falta el teléfono/);
    } finally {
      await client.query("rollback");
      client.release();
    }
  });
});

describe("WhatsApp: historial", () => {
  test("importar mensajes viejos no suma no leídos y marca el historial", async () => {
    await as(ids.admin, async (c) => {
      const msgs = [
        { telefono: "3170000000", wamid: "h1", direccion: "entrante", enviado_at: "2026-12-01T10:00:00Z", texto: "Hola", nombre: ".." , kapso_conversacion_id: "k1" },
        { telefono: "3170000000", wamid: "h2", direccion: "saliente", enviado_at: "2026-12-01T10:05:00Z", texto: "Buenas", estado: "leido", kapso_conversacion_id: "k1" },
      ];
      const n = (await c.query("select public.wa_importar_historial($1::jsonb) n", [JSON.stringify(msgs)])).rows[0].n;
      assert.equal(n, 2);
      const conv = (await c.query("select * from wa_conversaciones where telefono = '573170000000'")).rows[0];
      assert.equal(conv.no_leidos, 0);
      assert.equal(conv.nombre, null, "un nombre sin letras no se guarda");
      assert.equal(conv.kapso_conversacion_id, "k1");
      assert.ok(conv.historial_at);
      assert.equal(conv.ultimo_texto, "Buenas");
    });
  });

  test("el técnico no puede importar", async () => {
    await as(ids.tec1, async (c) => {
      await assert.rejects(c.query("select public.wa_importar_historial('[]'::jsonb)"), /No autorizado/);
    });
  });
});

test("WhatsApp: un mensaje inválido en el historial no frena a los demás", async () => {
  await as(ids.admin, async (c) => {
    const msgs = [
      { telefono: null, wamid: "x1", direccion: "entrante", enviado_at: "2026-12-01T10:00:00Z", texto: "sin dueño" },
      { telefono: "3180000000", wamid: "x2", direccion: "entrante", enviado_at: "2026-12-01T10:00:00Z", texto: "ok" },
    ];
    const n = (await c.query("select public.wa_importar_historial($1::jsonb) n", [JSON.stringify(msgs)])).rows[0].n;
    assert.equal(n, 1);
  });
});

describe("WhatsApp: citas, asignación y etiquetas", () => {
  test("se guarda el mensaje citado (webhook e historial)", async () => {
    await as(ids.admin, async (c) => {
      await c.query("select public.wa_registrar_mensaje(p_telefono => '3190000000', p_wamid => 'q1', p_direccion => 'entrante', p_enviado_at => now(), p_texto => 'Hola')");
      await c.query("select public.wa_registrar_mensaje(p_telefono => '3190000000', p_wamid => 'q2', p_direccion => 'saliente', p_enviado_at => now(), p_texto => 'Respuesta', p_responde_a => 'q1')");
      const msgs = [{ telefono: "3190000000", wamid: "q3", direccion: "entrante", enviado_at: "2026-12-01T10:00:00Z", texto: "Viejo", responde_a: "q2" }];
      await c.query("select public.wa_importar_historial($1::jsonb)", [JSON.stringify(msgs)]);
      const r = (await c.query("select wamid, responde_a from wa_mensajes where wamid in ('q2','q3') order by wamid")).rows;
      assert.deepEqual(r.map((x) => x.responde_a), ["q1", "q2"]);
    });
  });

  test("el admin asigna el chat y pone etiquetas; el técnico no", async () => {
    await as(ids.admin, async (c) => {
      const conv = (await c.query("select public.wa_registrar_mensaje(p_telefono => '3190000001', p_wamid => 'q9', p_direccion => 'entrante', p_enviado_at => now(), p_texto => 'Hola') id")).rows[0].id;
      await c.query("update wa_conversaciones set asignado_a = $1, etiquetas = '{Cotización,Urgente}' where id = $2", [ids.admin, conv]);
      const r = (await c.query("select asignado_a, etiquetas from wa_conversaciones where id = $1", [conv])).rows[0];
      assert.equal(r.asignado_a, ids.admin);
      assert.deepEqual(r.etiquetas, ["Cotización", "Urgente"]);
      await assert.rejects(c.query("update wa_conversaciones set etiquetas = $1 where id = $2", [Array.from({ length: 11 }, (_, i) => `e${i}`), conv]));
    });
    await as(ids.tec1, async (c) => {
      const r = await c.query("update wa_conversaciones set etiquetas = '{x}' returning id");
      assert.equal(r.rowCount, 0, "el técnico no ve ni cambia chats");
    });
  });
});

test("WhatsApp: un chat viejo con el mensaje de una campaña queda con esa campaña", async () => {
  await as(ids.admin, async (c) => {
    const camp = (await c.query("insert into campanas (nombre, mensaje_whatsapp) values ('Neveras dic', 'Hola, quiero información sobre reparación de neveras') returning id")).rows[0].id;
    const msgs = [{ telefono: "3110000077", wamid: "hc1", direccion: "entrante", enviado_at: "2026-12-01T10:00:00Z", texto: "hola quiero informacion sobre reparacion de NEVERAS!!" }];
    await c.query("select public.wa_importar_historial($1::jsonb)", [JSON.stringify(msgs)]);
    const r = (await c.query("select w.campana_id, cl.campana_id cc from wa_conversaciones w join clientes cl on cl.id = w.cliente_id where w.telefono = '573110000077'")).rows[0];
    assert.equal(r.campana_id, camp);
    assert.equal(r.cc, camp);
    const f = (await c.query("select leads from public.finanzas_por_campana('2026-12-01', '2026-12-01') where campana_id = $1", [camp])).rows[0];
    assert.equal(f.leads, 1, "el contacto cuenta como lead de la campaña");
  });
});
