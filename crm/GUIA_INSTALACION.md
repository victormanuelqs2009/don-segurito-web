# Guía de instalación del CRM (paso a paso, sin programar)

Tiempo aproximado: 30 a 45 minutos. Necesitas un computador con navegador.
Vas a hacer 4 cosas: **(A)** crear la base de datos en Supabase,
**(B)** crear los usuarios, **(C)** publicar la app en Vercel y
**(D)** conectar el dominio `app.donsegurito.com`.

> 🔒 Regla de oro: las llaves que dicen **secret** o **service_role** nunca se
> pegan en la app, en GitHub ni en WhatsApp. Solo usamos la llave **publishable**
> (o "anon"), que es pública por diseño.

---

## A. Crear la base de datos en Supabase

1. Entra a <https://supabase.com> y crea una cuenta (puedes usar tu GitHub).
2. Clic en **New project**.
   - **Name:** `don-segurito`
   - **Database password:** clic en "Generate a password" y **guárdala** en un lugar seguro.
   - **Region:** la más cercana, por ejemplo *East US (North Virginia)* o *São Paulo*.
   - Clic en **Create new project** y espera 1–2 minutos.
3. En el menú de la izquierda abre **SQL Editor**.
4. Vas a pegar 5 archivos, **uno por uno y en este orden**. Están en GitHub, en la
   carpeta `crm/supabase/migrations/`:
   1. `20261211000100_esquema_base.sql`
   2. `20261211000200_reglas_de_negocio.sql`
   3. `20261211000300_seguridad_rls.sql`
   4. `20261211000400_storage_fotos.sql`
   5. `20261211000500_configuracion_inicial.sql`

   Para cada uno: ábrelo en GitHub → botón **Raw** (o el ícono de copiar) →
   copia todo → en Supabase clic en **New query** → pega → **Run**. Debe decir
   *Success. No rows returned*. Si sale un error rojo, para y mándame captura.
5. Desactiva el registro libre (solo ustedes crean usuarios):
   **Authentication → Sign In / Providers** → apaga **Allow new users to sign up** → **Save**.
   Deja activado **Email** como proveedor.

## B. Crear los usuarios (2 admin + 2 técnicos)

> **Forma fácil (recomendada):** entra a la app con tu usuario de administrador y ve a
> **Más → Administración → Usuarios → + Nueva persona**. Escribe nombre, rol, un
> **usuario** (por ejemplo `raimon`) y una contraseña. No necesita correo: la persona
> entra escribiendo ese usuario en la pantalla de inicio. Si es técnico, queda creado
> con su comisión. Cada uno puede cambiar su contraseña en **Más → Cambiar mi
> contraseña**, y el admin puede ponerle una nueva si la olvida.
> (Necesita la variable `SUPABASE_SECRET_KEY` en Vercel, la misma de la sección F.)
>
> La forma manual de abajo, con correos, sigue sirviendo.

1. Ve a **Authentication → Users → Add user → Create new user**.
2. Escribe el correo y una contraseña, y marca **Auto Confirm User**. Clic en **Create user**.
3. Repite para cada persona: tú, tu papá y los 2 técnicos (cada uno con su correo).
4. Para que tú y tu papá sean **administradores** y cargar los datos de ejemplo:
   - Abre `crm/supabase/seed.sql` en GitHub y cópialo.
   - En **SQL Editor → New query**, pégalo.
   - Arriba del archivo hay 6 líneas marcadas con ✏️: cambia los correos por
     los reales (los 2 admin y los 2 técnicos) y los nombres de los admin.
   - **Run**. Debe decir *Datos de ejemplo cargados*.

   Esto crea 2 técnicos, 3 campañas, 9 clientes y 11 órdenes en distintas etapas.
   Cuando ya quieran trabajar con datos reales, corre `borrar_datos_demo.sql` en el
   SQL Editor (borra clientes, órdenes, campañas, técnicos y gastos, no los usuarios).

   > Si en el futuro necesitas hacer admin a alguien sin el seed, pega esto en el
   > SQL Editor cambiando el correo:
   > ```sql
   > update public.profiles set rol = 'admin'
   > where id = (select id from auth.users where email = 'correo@ejemplo.com');
   > ```

5. Copia las 2 llaves que necesita la app: **Project Settings → API Keys** (o **Data API**):
   - **Project URL** (algo como `https://abcd1234.supabase.co`)
   - **Publishable key** (empieza por `sb_publishable_…`). Si tu proyecto muestra
     "anon public" en vez de publishable, usa esa.

## C. Publicar la app en Vercel

1. Entra a <https://vercel.com> y crea una cuenta con tu GitHub.
2. **Add New… → Project** → busca `don-segurito-web` → **Import**.
3. En la configuración:
   - **Root Directory:** clic en **Edit** y elige la carpeta **`crm`** (¡importante!).
   - **Framework Preset:** Next.js (se detecta solo).
   - Abre **Environment Variables** y agrega 2:

     | Name | Value |
     | ---- | ----- |
     | `NEXT_PUBLIC_SUPABASE_URL` | la Project URL del paso B.5 |
     | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | la Publishable key del paso B.5 |
4. Clic en **Deploy** y espera 1–2 minutos. Te da un enlace tipo
   `don-segurito-web.vercel.app`. Ábrelo y entra con tu correo y contraseña.

> Si cambias una variable después, ve a **Deployments → ⋯ → Redeploy** para que tome el cambio.

## D. Conectar app.donsegurito.com

1. En Vercel, dentro del proyecto: **Settings → Domains → Add** → escribe
   `app.donsegurito.com` → **Add**.
2. Vercel te mostrará un registro **CNAME** (Name: `app`, Value: algo como
   `cname.vercel-dns.com` u otro valor que te indique). Copia exactamente lo que
   te muestre.
3. Entra donde compraste el dominio donsegurito.com (GoDaddy, Namecheap, Hostinger,
   Google/Squarespace, etc.) → **DNS** → **Agregar registro**:
   - Tipo: `CNAME`
   - Nombre/Host: `app`
   - Valor/Apunta a: lo que te dio Vercel
   - TTL: automático
   No toques los registros que ya existen (son los del sitio actual).
4. Espera de 5 minutos a unas horas. Cuando Vercel muestre ✅ "Valid Configuration",
   ya funciona con candado (https).
5. En Supabase: **Authentication → URL Configuration** → **Site URL** =
   `https://app.donsegurito.com` → **Save**.

## E. Instalar en el celular

- **Android (Chrome):** abre `app.donsegurito.com`, menú ⋮ → **Instalar aplicación**.
- **iPhone (Safari):** botón Compartir → **Agregar a inicio**.

## ¿Qué probar en esta Fase 1?

1. Entrar como admin: ves "+ Nuevo lead", citas de hoy, pendientes de cobro y en
   **Más** aparecen Finanzas, Comisiones y Administración.
2. Entrar como técnico: solo ves **tus** citas y órdenes; si escribes
   `/finanzas` en la barra te devuelve al inicio.
3. Instalar la app en el celular y abrirla desde el ícono.
4. Contraseña equivocada → mensaje "Correo o contraseña incorrectos".

Las pantallas de órdenes, agenda, clientes, etc. muestran "Fase 2/3/4": se
construyen en las próximas fases.

## F. Gasto de Meta Ads automático (Fase 5)

Con esto la app le pregunta a Meta, todos los días a las 6 a. m., cuánto se
gastó en cada campaña, y lo pone en **Finanzas** como pauta. Solo **lee** el
gasto: no puede cambiar ni pausar anuncios. Necesitas ser administrador del
Business Manager donde está la cuenta publicitaria.

> Nunca pegues estos tokens o llaves en un chat ni en un archivo del repo.
> Solo van en Vercel.

### F1. Crear una app de Meta (una sola vez)

1. Entra a <https://developers.facebook.com/apps> → **Crear app**.
2. Elige el caso de uso **Otro** → tipo **Negocio (Business)**.
3. Nombre: `CRM Don Segurito`. En "Portafolio comercial" elige el Business
   Manager de Don Segurito → **Crear app**.

### F2. Crear el usuario del sistema y su token

1. Entra a <https://business.facebook.com/settings> (Configuración del negocio).
2. **Usuarios → Usuarios del sistema → Agregar**. Nombre `crm`, rol
   **Empleado** → Crear.
3. Con `crm` seleccionado: **Asignar activos → Cuentas publicitarias** → elige
   la cuenta de Don Segurito → activa solo **Ver rendimiento** → Guardar.
4. Con `crm` seleccionado otra vez: **Asignar activos → Apps** → elige
   `CRM Don Segurito` → activa **Desarrollar app** (o control total) → Guardar.
   Sin este paso, al generar el token sale "No hay permisos disponibles".
5. **Generar nuevo token** → elige la app `CRM Don Segurito` → caducidad
   **Nunca** → marca el permiso **ads_read** → Generar. (Si `ads_read` no
   aparece en la lista: en developers.facebook.com abre la app → **Agregar
   producto** → **API de marketing**, y vuelve a intentar.)
6. Copia el token (empieza por `EAA...`). Meta solo lo muestra una vez; si lo
   pierdes, genera otro.

### F3. El número de la cuenta publicitaria

En el Administrador de anuncios mira la barra de direcciones: el número que va
después de `act=` (ej. `act=1234567890`). Ese es el ID.

### F4. La llave secreta de Supabase

La necesita solo la tarea automática de las 6 a. m. (el botón "Sincronizar
ahora" funciona sin ella).

1. Supabase → **Project Settings → API Keys** → en **Secret keys** pulsa
   **New secret key**, nombre `vercel-cron` → copia la llave (`sb_secret_...`).

### F5. Ponerlo en Vercel

En Vercel → proyecto → **Settings → Environment Variables**, agrega (para
Production y Preview):

| Nombre | Valor |
| ------ | ----- |
| `META_ACCESS_TOKEN` | el token de F2 (`EAA...`) |
| `META_AD_ACCOUNT_ID` | el número de F3 |
| `SUPABASE_SECRET_KEY` | la llave de F4 (`sb_secret_...`) |
| `CRON_SECRET` | inventa una clave larga (30+ letras y números al azar) |

Luego **Deployments → ⋯ en el último → Redeploy**.

### F6. Probar

1. En la app, **Finanzas → Meta Ads → Sincronizar ahora**. Debe decir
   "Listo: N registros por anuncio y N conversaciones".
2. Las campañas de Meta aparecen solas en la app (con el mismo nombre) y su
   gasto, conversaciones y clics quedan en esa campaña. Cuando registres un lead
   que llegó por un anuncio, elige esa campaña.
3. Desde ese momento **no registres a mano la pauta de Meta** (se contaría dos
   veces). Si ya habías anotado a mano recargas de Meta de este mes o del
   anterior, bórralas en Finanzas.
4. En Vercel → **Settings → Cron Jobs** debe aparecer `/api/cron/meta` todos
   los días.

Si sale "El token de Meta venció o no es válido", repite F2 y cambia
`META_ACCESS_TOKEN` en Vercel (y Redeploy).

## G. WhatsApp en el CRM (con Kapso)

Con esto los chats de tu WhatsApp Business aparecen en el menú **WhatsApp**
del CRM, y puedes responder desde ahí (texto y fotos). **Tu número sigue
funcionando igual en la app WhatsApp Business del celular**: lo que respondas
en un lado se ve en el otro. Kapso es socio oficial de Meta, así que no hay
riesgo de bloqueo.

> Nunca pegues llaves ni secretos en un chat ni en un archivo del repo.
> Solo van en Vercel.

### G1. Preparar el celular

1. Actualiza **WhatsApp Business** desde la Play Store / App Store.
2. Si respondes chats desde la bandeja de **Meta Business Suite**, desconecta
   ahí WhatsApp antes de seguir (Kapso no deja conectar un número que esté en
   esa bandeja).

### G2. Conectar el número en Kapso

1. Entra a <https://kapso.ai> y crea una cuenta (plan gratis).
2. Busca **Conectar WhatsApp** y elige **WhatsApp Business App**
   (coexistencia). No elijas "número nuevo".
3. Entra con tu Facebook, elige el portafolio comercial de Don Segurito y llena
   los datos del negocio (nombre, dirección, teléfono y la página web).
4. Cuando salga un **código QR**, escanéalo desde WhatsApp Business en el
   celular. Si en vez del QR te pide un código por SMS o llamada, **para** y
   mándame captura: eso movería el número y sacaría la app del celular.
5. Acepta **sincronizar el historial** y deja la app abierta unos minutos.
6. Si Kapso te pide pasar a un plan pago para usar esta opción, para y
   avísame antes de pagar.

### G3. Las llaves

1. En Kapso abre el número conectado y copia su **Phone number ID** (un número
   largo).
2. En Kapso → **API keys** → crea una llave nueva y cópiala.

### G4. La tabla de WhatsApp en Supabase

En Supabase → **SQL Editor** → **New query** → pega el archivo
`crm/supabase/migrations/20261222000100_whatsapp.sql` → **Run**. Debe decir
*Success*. (Ya quedó aplicado en el proyecto `donsegurito app` el 12 de diciembre de 2026.)

### G5. Ponerlo en Vercel

En Vercel → proyecto → **Settings → Environment Variables** agrega (Production
y Preview):

| Nombre | Valor |
| ------ | ----- |
| `KAPSO_API_KEY` | la llave de G3 |
| `KAPSO_PHONE_NUMBER_ID` | el Phone number ID de G3 |
| `KAPSO_WEBHOOK_SECRET` | inventa una clave larga (30+ letras y números al azar), o la que te dé Kapso en G6 |
| `SUPABASE_SECRET_KEY` | ya la tienes de la sección F4 (si no, créala igual) |

Luego **Deployments → ⋯ en el último → Redeploy**.

### G6. El webhook (para que los mensajes lleguen solos)

1. En Kapso → **Webhooks** del número → **Agregar webhook**.
2. URL: `https://app.donsegurito.com/api/whatsapp/webhook`
3. Secreto: si Kapso te deja escribirlo, pon **la misma clave** de
   `KAPSO_WEBHOOK_SECRET`. Si Kapso te genera uno, cópialo, ponlo en Vercel
   como `KAPSO_WEBHOOK_SECRET` y vuelve a hacer **Redeploy**.
4. Eventos: marca **message received**, **message sent**, **message delivered**,
   **message read** y **message failed**.
5. Guarda.

### G7. Probar

1. Desde otro celular escribe al WhatsApp de Don Segurito. En segundos debe
   aparecer en **WhatsApp** del CRM con el punto verde de "sin leer".
2. Ábrelo y responde desde el CRM. La respuesta llega al cliente y también se
   ve en la app del celular.
3. Responde algo desde el celular: debe aparecer en el CRM con un 📱.
4. Si el chat es de alguien nuevo, toca **Crear lead**: el formulario sale
   prellenado con el nombre, el teléfono, el primer mensaje y la campaña.

**Ojo con las 24 horas:** desde el CRM solo puedes responder dentro de las 24
horas siguientes al último mensaje del cliente (regla de Meta). Pasado ese
tiempo, escríbele desde WhatsApp Business en el celular, que sigue siendo
gratis. Recuerda abrir la app del celular al menos una vez cada 13 días.
