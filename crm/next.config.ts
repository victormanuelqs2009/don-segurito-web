import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App interna con sesión: todas las páginas se generan por petición.
  experimental: {
    // Guarda en el celular por 30 s las páginas ya visitadas: volver a un menú
    // es instantáneo. Al guardar algo (server actions) se refresca solo.
    staleTimes: { dynamic: 30, static: 180 },
    // Fotos que se envían por WhatsApp desde el chat (ya van comprimidas).
    serverActions: { bodySizeLimit: "4mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        // El service worker siempre se revisa para tomar la versión nueva.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
