"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

const UMBRAL = 70; // px que hay que jalar para actualizar
const MAXIMO = 110;

/** Hay algo con scroll propio (chat, tablero, modal) que no está arriba del todo. */
function dentroDeScroll(el: Element | null): boolean {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.matches("input, textarea, select, [data-sin-tirar], .chat-alto")) return true;
    if (n.scrollTop > 0) return true;
  }
  return false;
}

/**
 * "Jalar hacia abajo para actualizar", como en las apps del celular.
 * Vuelve a pedir los datos de la página sin recargarla entera (sin pantallazo blanco).
 * Reemplaza el de Chrome, que se desactiva en globals.css (overscroll-behavior).
 */
export function TirarParaActualizar() {
  const router = useRouter();
  const [cargando, iniciar] = useTransition();
  const circulo = useRef<HTMLDivElement>(null);
  const cargandoRef = useRef(false);
  useEffect(() => {
    cargandoRef.current = cargando;
  }, [cargando]);

  useEffect(() => {
    let y0 = 0;
    let x0 = 0;
    let jalando: boolean | null = null; // null = aún no se sabe la dirección
    let distancia = 0;
    let activo = false;

    const pintar = (d: number, animar: boolean) => {
      const el = circulo.current;
      if (!el) return;
      el.style.transition = animar ? "transform 200ms ease-out, opacity 200ms ease-out" : "none";
      el.style.transform = `translate(-50%, ${d - 48}px) rotate(${d * 3}deg)`;
      el.style.opacity = String(Math.min(1, d / UMBRAL));
    };

    const inicio = (e: TouchEvent) => {
      activo = false;
      if (e.touches.length !== 1 || cargandoRef.current || window.scrollY > 0) return;
      if (dentroDeScroll(e.target as Element)) return;
      if (document.querySelector("dialog[open], [aria-modal='true']")) return;
      y0 = e.touches[0].clientY;
      x0 = e.touches[0].clientX;
      jalando = null;
      distancia = 0;
      activo = true;
    };

    const mover = (e: TouchEvent) => {
      if (!activo) return;
      const dy = e.touches[0].clientY - y0;
      const dx = e.touches[0].clientX - x0;
      if (jalando === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        jalando = dy > 0 && Math.abs(dy) > Math.abs(dx);
        if (!jalando) {
          activo = false;
          return;
        }
      }
      distancia = Math.min(MAXIMO, dy * 0.5);
      pintar(distancia, false);
    };

    const fin = () => {
      if (!activo) return;
      activo = false;
      if (distancia >= UMBRAL) {
        pintar(UMBRAL, true);
        navigator.vibrate?.(10);
        iniciar(() => router.refresh());
      } else {
        pintar(0, true);
      }
    };

    document.addEventListener("touchstart", inicio, { passive: true });
    document.addEventListener("touchmove", mover, { passive: true });
    document.addEventListener("touchend", fin);
    document.addEventListener("touchcancel", fin);
    return () => {
      document.removeEventListener("touchstart", inicio);
      document.removeEventListener("touchmove", mover);
      document.removeEventListener("touchend", fin);
      document.removeEventListener("touchcancel", fin);
    };
  }, [router]);

  // Al terminar de actualizar, el círculo se esconde.
  useEffect(() => {
    const el = circulo.current;
    if (!cargando && el && el.style.opacity !== "" && el.style.opacity !== "0") {
      el.style.transition = "transform 200ms ease-out, opacity 200ms ease-out";
      el.style.transform = "translate(-50%, -48px)";
      el.style.opacity = "0";
    }
  }, [cargando]);

  return (
    <div
      ref={circulo}
      aria-hidden
      className="pointer-events-none fixed left-1/2 z-40 grid h-10 w-10 place-items-center rounded-full bg-white text-marca opacity-0 shadow-md md:hidden"
      style={{ top: "calc(3.5rem + env(safe-area-inset-top) + 8px)", transform: "translate(-50%, -48px)" }}
    >
      <svg viewBox="0 0 24 24" className={`h-5 w-5 ${cargando ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
        <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" />
      </svg>
    </div>
  );
}
