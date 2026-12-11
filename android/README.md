# App Android de Don Segurito

APK que abre **app.donsegurito.com** a pantalla completa (Trusted Web Activity),
con el ícono y los colores de la marca. No tiene lógica propia: todo cambio que
se publique en la web llega solo a la app, sin reinstalar.

## Descargar
GitHub > **Releases** > la última "App Android Don Segurito" > `DonSegurito.apk`.
Se construye sola en cada cambio de `android/` en `main`, o a mano en
**Actions > Android (APK) > Run workflow**.

## Instalar en el celular
1. Abre el enlace de la APK en el celular (o recíbela por WhatsApp) y tócala.
2. Si Android lo pide, permite "Instalar apps de origen desconocido" para Chrome/WhatsApp.
3. Abre **Don Segurito** desde el menú de apps e inicia sesión.

## Firma
La APK se firma con la llave `donsegurito.jks`, guardada en los secretos del
repositorio (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`). Guarda una
copia de esa llave: sin ella no se pueden publicar actualizaciones que se
instalen encima de la versión anterior.

El archivo `crm/public/.well-known/assetlinks.json` tiene la huella SHA-256 de
esa llave. Gracias a él la app se abre sin la barra de direcciones. Si algún día
se sube a Play Store, hay que agregar ahí también la huella de "App signing" de
Google Play.
