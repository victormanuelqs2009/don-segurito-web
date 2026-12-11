"use client";

import { useActionState } from "react";
import { iniciarSesion, type EstadoLogin } from "./actions";
import { Etiqueta, MensajeError, claseBoton, claseInput } from "@/components/ui";

export function FormularioLogin() {
  const [estado, accion, enviando] = useActionState<EstadoLogin, FormData>(iniciarSesion, {});

  return (
    <form action={accion} className="space-y-4">
      <div>
        <Etiqueta htmlFor="email">Correo</Etiqueta>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={estado.email}
          className={claseInput}
        />
      </div>
      <div>
        <Etiqueta htmlFor="password">Contraseña</Etiqueta>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={claseInput}
        />
      </div>
      <MensajeError error={estado.error} />
      <button
        type="submit"
        disabled={enviando}
        className={`${claseBoton} w-full`}
      >
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
