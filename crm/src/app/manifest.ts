import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Don Segurito · Servicio Técnico",
    short_name: "Don Segurito",
    description: "CRM interno: contactos, órdenes, agenda y finanzas",
    lang: "es-CO",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone"],
    // Si la app ya está abierta, un acceso directo la reutiliza en vez de abrir otra ventana.
    launch_handler: { client_mode: ["navigate-existing", "auto"] },
    categories: ["business", "productivity"],
    prefer_related_applications: false,
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#0c1f3d",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nuevo lead", short_name: "Nuevo lead", url: "/leads/nuevo", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Agenda", url: "/agenda", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Órdenes", url: "/ordenes", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
