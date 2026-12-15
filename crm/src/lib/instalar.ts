"use client";

// Estado de "instalar la app" compartido por toda la página.
// Chrome avisa una sola vez (al cargar) que la app se puede instalar
// (evento beforeinstallprompt). Se guarda aquí para poder usarlo después,
// cuando el usuario toque "Instalar" en cualquier menú.

type EventoInstalar = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type EstadoInstalar = {
  /** Ya se está usando como app (instalada en Android/iPhone o la APK). */
  instalada: boolean;
  /** Chrome permite instalarla con un toque. */
  puedeInstalar: boolean;
  plataforma: "android" | "ios" | "otro";
};

const APK_URL = "https://github.com/victormanuelqs2009/don-segurito-web/releases/latest/download/DonSegurito.apk";
export { APK_URL };

let evento: EventoInstalar | null = null;
let estado: EstadoInstalar | null = null;
const oyentes = new Set<() => void>();

function avisar() {
  estado = null;
  oyentes.forEach((f) => f());
}

/** Abierta como app: ventana propia (PWA), iPhone "Agregar a inicio" o la APK de Android. */
export function esModoApp(): boolean {
  if (typeof window === "undefined") return false;
  if (sessionStorage.getItem("modo-app") === "1") return true;
  const app =
    matchMedia("(display-mode: standalone)").matches ||
    matchMedia("(display-mode: fullscreen)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    document.referrer.startsWith("android-app://");
  if (app) sessionStorage.setItem("modo-app", "1");
  return app;
}

/** Se llama una vez al cargar la app (ModoApp, en el layout raíz). */
export function escucharInstalacion() {
  const antes = (e: Event) => {
    e.preventDefault(); // Se muestra nuestro botón en vez del aviso de Chrome.
    evento = e as EventoInstalar;
    avisar();
  };
  const instalada = () => {
    evento = null;
    sessionStorage.setItem("modo-app", "1");
    avisar();
  };
  window.addEventListener("beforeinstallprompt", antes);
  window.addEventListener("appinstalled", instalada);
  return () => {
    window.removeEventListener("beforeinstallprompt", antes);
    window.removeEventListener("appinstalled", instalada);
  };
}

export function suscribir(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

export function leerEstado(): EstadoInstalar {
  if (!estado) {
    const ua = navigator.userAgent;
    estado = {
      instalada: esModoApp(),
      puedeInstalar: evento !== null,
      plataforma: /android/i.test(ua) ? "android" : /iphone|ipad|ipod/i.test(ua) ? "ios" : "otro",
    };
  }
  return estado;
}

/** Muestra el diálogo de instalación de Chrome. Devuelve true si el usuario aceptó. */
export async function instalar(): Promise<boolean> {
  if (!evento) return false;
  const e = evento;
  await e.prompt();
  const { outcome } = await e.userChoice;
  evento = null;
  avisar();
  return outcome === "accepted";
}
