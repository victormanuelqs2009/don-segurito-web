"use client";

import { useActionState } from "react";
import { claseBoton, claseInput, Etiqueta, MensajeError, MensajeOk } from "@/components/ui";
import { cambiarMiContrasena, type EstadoClave } from "./actions";

export function CambiarContrasena() {
  const [estado, accion, enviando] = useActionState<EstadoClave, FormData>(cambiarMiContrasena, {});
  return (
    <details className="rounded-2xl bg-white p-4 shadow-sm">
      <summary className="cursor-pointer font-medium text-gray-800">Cambiar mi contraseña</summary>
      <form action={accion} className="mt-3 space-y-3">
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
