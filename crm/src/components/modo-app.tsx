"use client";

import { useEffect, useSyncExternalStore } from "react";
import { esModoApp, escucharInstalacion, leerEstado, suscribir, type EstadoInstalar } from "@/lib/instalar";

/** Lo que vuelve la página "app": se monta una vez en el layout raíz. */
export function ModoApp() {
  useEffect(() => {
    const quitar = escucharInstalacion();
    if (esModoApp()) document.documentElement.classList.add("modo-app");

    // Mantener presionado un botón, enlace o imagen no abre el menú de Chrome
    // ("Abrir en pestaña nueva", "Descargar imagen"...). Los textos normales y
    // los campos se siguen pudiendo copiar.
    const menu = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t?.closest) return;
      if (t.closest("input, textarea, [contenteditable='true'], .seleccionable")) return;
      if (t.closest("a, button, img, nav, header, summary, label, [role='button']")) e.preventDefault();
    };
    document.addEventListener("contextmenu", menu);
    return () => {
      quitar();
      document.removeEventListener("contextmenu", menu);
    };
  }, []);
  return null;
}

/** Estado de instalación (null mientras se dibuja en el servidor). */
export function useInstalar(): EstadoInstalar | null {
  return useSyncExternalStore(suscribir, leerEstado, () => null);
}
