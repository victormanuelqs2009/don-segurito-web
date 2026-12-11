"use client";

import { useState, useTransition } from "react";
import { formatoFechaHora } from "@/lib/formato";
import { claseBotonSecundario, MensajeError, MensajeOk } from "@/components/ui";
import { sincronizarMetaAhora } from "../finanzas/actions";

export type UltimaSync = {
  created_at: string;
  origen: "automatica" | "manual";
  ok: boolean;
  filas: number;
  mensaje: string | null;
} | null;

export function MetaAds({ configurado, ultima }: { configurado: boolean; ultima: UltimaSync }) {
  const [pendiente, start] = useTransition();
  const [resultado, setResultado] = useState<{ ok: boolean; mensaje: string } | null>(null);

  if (!configurado) {
    return (
      <p className="text-sm text-gray-600">
        Aún no está conectado. Cuando pongas el token de Meta en Vercel (ver la guía de instalación, Fase 5), el gasto de cada campaña
        llegará solo todos los días. Mientras tanto, registra la pauta a mano abajo.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">
        El gasto de cada anuncio llega solo todos los días (desde el 1 del mes pasado). Cada campaña de Meta aparece sola en Resultados. Esos gastos dicen “Meta (automático)” y no se
        borran a mano. No registres a mano la pauta de Meta para no contarla dos veces.
      </p>
      {ultima && (
        <p className={`text-sm ${ultima.ok ? "text-gray-700" : "text-red-600"}`}>
          Última sincronización: {formatoFechaHora(ultima.created_at)} ({ultima.origen === "automatica" ? "automática" : "manual"}) ·{" "}
          {ultima.ok ? "sin errores" : ultima.mensaje}
        </p>
      )}
      <button
        type="button"
        disabled={pendiente}
        className={claseBotonSecundario}
        onClick={() => start(async () => setResultado(await sincronizarMetaAhora()))}
      >
        {pendiente ? "Sincronizando…" : "Sincronizar ahora"}
      </button>
      {resultado && (resultado.ok ? <MensajeOk texto={resultado.mensaje} /> : <MensajeError error={resultado.mensaje} />)}
    </div>
  );
}
