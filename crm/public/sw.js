// Service worker básico de Don Segurito.
// - Guarda en caché los íconos y la página "sin conexión".
// - Las páginas siempre se piden a la red (los datos son privados y cambian);
//   si no hay internet, muestra offline.html.
// - Nunca guarda respuestas de Supabase ni datos de clientes.
const CACHE = "don-segurito-v3";
const ARCHIVOS = ["/offline.html", "/icon-192.png", "/icon-512.png", "/logo-don-segurito.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
      // La página se empieza a pedir mientras arranca el service worker: abrir la
      // app no espera por él.
      self.registration.navigationPreload?.enable(),
    ]),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          return (await event.preloadResponse) || (await fetch(req));
        } catch {
          return (await caches.match("/offline.html")) || Response.error();
        }
      })(),
    );
    return;
  }

  // Archivos estáticos con nombre versionado de Next y los íconos: caché primero.
  if (url.pathname.startsWith("/_next/static/") || ARCHIVOS.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copia = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copia));
            }
            return res;
          }),
      ),
    );
  }
});
