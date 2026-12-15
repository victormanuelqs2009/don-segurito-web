"use client";

import { useState, useSyncExternalStore } from "react";
import { APK_URL, instalar } from "@/lib/instalar";
import { useInstalar } from "./modo-app";
import { Icono } from "./icono";

const OCULTO = "aviso-instalar-oculto";

function useOcultoGuardado() {
  const guardado = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(OCULTO) === "1",
    () => true,
  );
  const [oculto, setOculto] = useState(false);
  return [
    guardado || oculto,
    () => {
      localStorage.setItem(OCULTO, "1");
      setOculto(true);
    },
  ] as const;
}

/**
 * Aviso arriba en el celular cuando la app se está usando dentro de Chrome:
 * invita a instalarla para que abra a pantalla completa, como app.
 */
export function AvisoInstalar() {
  const estado = useInstalar();
  const [oculto, ocultar] = useOcultoGuardado();
  if (!estado || estado.instalada || oculto || estado.plataforma === "otro") return null;
  if (estado.plataforma === "android" && !estado.puedeInstalar) return null;

  return (
    <div className="tarjeta animate-entrada mb-4 flex items-center gap-3 p-3 md:hidden">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-acento-claro text-acento-oscuro">
        <Icono nombre="instalar" className="h-5 w-5" />
      </span>
      <p className="min-w-0 flex-1 text-sm leading-snug text-gray-700">
        <b className="text-gray-900">Instala la app</b>
        <br />
        Abre a pantalla completa, sin la barra de Chrome.
      </p>
      {estado.puedeInstalar ? (
        <button onClick={() => instalar()} className="min-h-10 rounded-xl bg-marca px-3 text-sm font-bold text-white">
          Instalar
        </button>
      ) : (
        <a href="/mas#instalar" className="min-h-10 content-center rounded-xl bg-marca px-3 text-sm font-bold text-white">
          Cómo
        </a>
      )}
      <button onClick={ocultar} aria-label="Ahora no" className="grid h-10 w-8 place-items-center text-gray-400">
        ✕
      </button>
    </div>
  );
}

/** Sección "Instalar la app" del menú Más. */
export function SeccionInstalar() {
  const estado = useInstalar();
  if (!estado) return null;

  if (estado.instalada) {
    return (
      <div className="tarjeta flex items-center gap-3 px-4 py-3 text-sm text-gray-700">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">✓</span>
        Estás usando la app instalada.
      </div>
    );
  }

  return (
    <section id="instalar" className="tarjeta space-y-3 p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-acento-claro text-acento-oscuro">
          <Icono nombre="instalar" className="h-5 w-5" />
        </span>
        <div>
          <p className="font-semibold text-gray-800">Instalar la app en el celular</p>
          <p className="text-sm text-gray-500">Abre a pantalla completa, con su ícono, sin la barra de Chrome.</p>
        </div>
      </div>

      {estado.puedeInstalar && (
        <button onClick={() => instalar()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-marca font-bold text-white">
          <Icono nombre="instalar" className="h-5 w-5" />
          Instalar Don Segurito
        </button>
      )}

      {estado.plataforma === "ios" ? (
        <p className="text-sm text-gray-600">
          <b className="text-gray-800">iPhone (Safari):</b> toca el botón Compartir (cuadro con flecha) y elige &quot;Agregar a
          inicio&quot;. Luego abre Don Segurito desde ese ícono.
        </p>
      ) : (
        <>
          {!estado.puedeInstalar && (
            <p className="text-sm text-gray-600">
              <b className="text-gray-800">Android (Chrome):</b> toca los tres puntos ⋮ arriba a la derecha y elige &quot;Instalar
              aplicación&quot;. Luego abre Don Segurito desde el ícono, no desde Chrome.
            </p>
          )}
          <a href={APK_URL} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-gray-200 font-semibold text-gray-700">
            <Icono nombre="descargar" className="h-5 w-5" />
            O descargar la app Android (APK)
          </a>
        </>
      )}
    </section>
  );
}
