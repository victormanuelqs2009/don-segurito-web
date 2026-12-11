# Base de datos (Supabase)

Las migraciones se aplican **en orden** (por el número del nombre):

1. `20261211000100_esquema_base.sql` – tipos y tablas
2. `20261211000200_reglas_de_negocio.sql` – funciones, cálculos y protecciones
3. `20261211000300_seguridad_rls.sql` – permisos y políticas por rol
4. `20261211000400_storage_fotos.sql` – bucket privado de fotos
5. `20261211000500_configuracion_inicial.sql` – datos del negocio

Luego, opcional, `seed.sql` (datos de ejemplo). Para quitarlos:
`borrar_datos_demo.sql`.

Nunca edites una migración que ya se aplicó en producción: crea una nueva con
un número mayor.
