# Don Segurito · CRM interno

App web (instalable en el celular) para registrar leads y clientes, gestionar
órdenes de servicio, agendar revisiones y ver finanzas del negocio.

- **Stack:** Next.js (App Router) + TypeScript + Tailwind CSS, Supabase
  (Postgres, Auth, Storage) con RLS por rol, PWA, despliegue en Vercel.
- **Carpeta:** todo el CRM vive en `crm/`. El resto del repositorio es el sitio
  público donsegurito.com (Firebase) y no se toca.
- **Guía paso a paso** para crear Supabase, Vercel y el dominio:
  [`GUIA_INSTALACION.md`](./GUIA_INSTALACION.md).

## Estado: Fase 3 lista

| Fase | Contenido | Estado |
| ---- | --------- | ------ |
| 1 | Setup, base de datos, RLS, login y roles, PWA, diseño móvil | ✅ |
| 2 | Clientes, leads, campañas, órdenes y kanban | ✅ |
| 3 | Calendario, técnicos, repuestos, fotos, comprobante PDF | ✅ |
| 4 | Panel financiero, ROAS y liquidación de comisiones | ✅ |
| 5 | Gasto de Meta Ads automático (Marketing API) | ✅ |
| 6 | Bandeja de WhatsApp con Kapso (coexistencia con la app del celular) | ✅ |

## Estructura

```
crm/
├── src/app/            Pantallas (login, inicio y secciones)
├── src/lib/            Supabase, sesión/roles, formato COP y fechas
├── public/             Íconos de la app, logo, service worker, página sin conexión
└── supabase/
    ├── migrations/     SQL versionado (tablas, reglas, RLS, fotos, configuración)
    ├── seed.sql        Datos de ejemplo
    ├── borrar_datos_demo.sql
    └── tests/          Pruebas de seguridad RLS y reglas de negocio
```

## Desarrollo local (para programadores)

```bash
cd crm
npm install
cp .env.example .env.local      # y llena las 2 variables
npm run dev                     # http://localhost:3000
```

Con Docker se puede levantar Supabase local con `npx supabase start`
(aplica migraciones y seed automáticamente).

### Pruebas

```bash
npm run test:db    # pruebas RLS y reglas de negocio (necesita Postgres local)
npm run lint
npm run build
```

`test:db` crea una base temporal `don_segurito_test`, aplica las migraciones y
el seed, y verifica entre otras cosas que un técnico **no** puede leer ni
modificar órdenes, clientes, repuestos, comisiones, campañas ni gastos que no
le corresponden. Usa `TEST_DATABASE_URL` (por defecto
`postgresql://postgres:postgres@localhost:5432/postgres`).

## Reglas de negocio clave (en la base de datos)

- Dinero en pesos enteros (COP, sin decimales). Fechas en America/Bogota.
- `valor_revision_cobrado` = 0 si el cliente aceptó la reparación; si no, el
  valor de la revisión (30.000 por defecto).
- `total_cobrado` = revisión cobrada + mano de obra + Σ(precio cliente × cantidad).
- `costo_repuestos` = Σ(costo negocio × cantidad).
- `comision_tecnico` se calcula y queda **congelada** al pasar a "cobrado".
- Utilidad de la orden = total cobrado − costo repuestos − comisión (se mostrará
  en Finanzas, solo admin).
