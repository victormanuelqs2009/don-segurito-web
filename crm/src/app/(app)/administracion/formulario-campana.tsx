"use client";

import { useActionState, useState } from "react";
import { enlaceWhatsApp, PLATAFORMAS } from "@/lib/formato";
import type { Campana } from "@/lib/tipos";
import { claseBoton, claseInput, Etiqueta, MensajeError, MensajeOk } from "@/components/ui";
import { guardarCampana, type EstadoCampana } from "./actions";

export function FormCampana({ campana, telefonoNegocio }: { campana?: Campana; telefonoNegocio: string }) {
  const [estado, accion, enviando] = useActionState<EstadoCampana, FormData>(guardarCampana.bind(null, campana?.id ?? null), {});
  const [mensaje, setMensaje] = useState(campana?.mensaje_whatsapp ?? "");
  const [copiado, setCopiado] = useState(false);
  const enlace = mensaje.trim() ? enlaceWhatsApp(telefonoNegocio, mensaje.trim()) : "";
  const sufijo = campana?.id ?? "nueva";

  return (
    <form action={accion} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Etiqueta htmlFor={`nombre-${sufijo}`}>Nombre</Etiqueta>
          <input id={`nombre-${sufijo}`} name="nombre" defaultValue={campana?.nombre} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor={`plataforma-${sufijo}`}>Plataforma</Etiqueta>
          <select id={`plataforma-${sufijo}`} name="plataforma" defaultValue={campana?.plataforma ?? "meta"} className={claseInput}>
            {Object.entries(PLATAFORMAS).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <Etiqueta htmlFor={`mensaje-${sufijo}`} opcional>
          Mensaje prellenado del anuncio
        </Etiqueta>
        <textarea
          id={`mensaje-${sufijo}`}
          name="mensaje_whatsapp"
          rows={2}
          value={mensaje}
          onChange={(e) => setMensaje(e.target.value)}
          placeholder="Ej: Hola Don Segurito, vi el anuncio de lavadoras"
          className={claseInput}
        />
        <p className="mt-1 text-xs text-gray-500">Usa un mensaje distinto en cada anuncio para saber de dónde llegó cada lead.</p>
      </div>
      {enlace && (
        <div className="rounded-xl bg-gray-50 p-3 text-xs">
          <p className="mb-1 font-medium text-gray-700">Enlace para el anuncio (clic a WhatsApp):</p>
          <p className="break-all text-gray-600">{enlace}</p>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(enlace);
              setCopiado(true);
              setTimeout(() => setCopiado(false), 2000);
            }}
            className="mt-2 font-semibold text-marca"
          >
            {copiado ? "¡Copiado!" : "Copiar enlace"}
          </button>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" name="activa" defaultChecked={campana?.activa ?? true} className="h-4 w-4" />
        Activa (aparece al registrar leads)
      </label>
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
      <button disabled={enviando} className={`${claseBoton} w-full`}>
        {enviando ? "Guardando…" : campana ? "Guardar cambios" : "Crear campaña"}
      </button>
    </form>
  );
}
