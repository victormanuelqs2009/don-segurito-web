"use client";

import { useActionState } from "react";
import { Icono } from "@/components/icono";
import { claseBoton, claseInput, Etiqueta, MensajeError, MensajeOk } from "@/components/ui";
import { cambiarMiContrasena, type EstadoClave } from "./actions";

export function CambiarContrasena() {
  const [estado, accion, enviando] = useActionState<EstadoClave, FormData>(cambiarMiContrasena, {});
  return (
    <details className="tarjeta group overflow-hidden">
      <summary className="sin-flecha flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3 font-semibold text-gray-800 hover:bg-gray-50">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-marca-claro text-marca">
          <Icono nombre="usuario" className="h-5 w-5" />
        </span>
        <span className="flex-1">Cambiar mi contraseña</span>
        <Icono nombre="derecha" className="h-5 w-5 text-gray-400 transition-transform group-open:rotate-90" />
      </summary>
      <form action={accion} className="space-y-3 border-t border-gray-100 px-4 py-3">
        <div>
          <Etiqueta htmlFor="clave-nueva">Contraseña nueva (mínimo 8)</Etiqueta>
          <input id="clave-nueva" name="contrasena" type="password" autoComplete="new-password" className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="clave-repetir">Repítela</Etiqueta>
          <input id="clave-repetir" name="repetir" type="password" autoComplete="new-password" className={claseInput} />
        </div>
        <MensajeError error={estado.error} />
        <MensajeOk texto={estado.ok} />
        <button disabled={enviando} className={`${claseBoton} w-full`}>
          {enviando ? "Guardando…" : "Cambiar contraseña"}
        </button>
      </form>
    </details>
  );
}
