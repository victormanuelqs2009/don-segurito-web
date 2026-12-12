"use client";

import { useActionState, useState } from "react";
import { crearLead, type EstadoLead } from "./actions";
import { claseBoton, claseInput, Etiqueta, MensajeError } from "@/components/ui";
import type { Campana, TipoEquipo } from "@/lib/tipos";

const EQUIPOS: { valor: TipoEquipo; nombre: string }[] = [
  { valor: "lavadora", nombre: "Lavadora" },
  { valor: "nevera", nombre: "Nevera" },
  { valor: "otro", nombre: "Otro" },
];

function normalizar(t: string) {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Busca la campaña cuyo mensaje prellenado aparece en el texto pegado del chat. */
function detectarCampana(texto: string, campanas: Campana[]): Campana | null {
  const t = normalizar(texto);
  if (!t) return null;
  let mejor: Campana | null = null;
  let largo = 0;
  for (const c of campanas) {
    const m = normalizar(c.mensaje_whatsapp ?? "");
    if (m.length >= 8 && t.includes(m) && m.length > largo) {
      mejor = c;
      largo = m.length;
    }
  }
  return mejor;
}

export function FormularioLead({ campanas, inicial }: { campanas: Campana[]; inicial?: Record<string, string> }) {
  const [estado, accion, enviando] = useActionState<EstadoLead, FormData>(crearLead, {});
  const v = estado.valores ?? inicial ?? {};
  const [campana, setCampana] = useState(v.campana_id ?? "");
  const [equipo, setEquipo] = useState<TipoEquipo>((v.tipo_equipo as TipoEquipo) || "lavadora");
  const [detectada, setDetectada] = useState<string | null>(null);

  return (
    <form action={accion} className="space-y-4">
      <div>
        <Etiqueta htmlFor="nombre">Nombre</Etiqueta>
        <input id="nombre" name="nombre" required autoComplete="off" defaultValue={v.nombre} className={claseInput} />
      </div>
      <div>
        <Etiqueta htmlFor="telefono">Teléfono / WhatsApp</Etiqueta>
        <input
          id="telefono"
          name="telefono"
          type="tel"
          inputMode="tel"
          required
          placeholder="300 123 4567"
          defaultValue={v.telefono}
          className={claseInput}
        />
      </div>

      <div>
        <Etiqueta htmlFor="campana_id">¿De qué campaña llegó?</Etiqueta>
        <select id="campana_id" name="campana_id" value={campana} onChange={(e) => setCampana(e.target.value)} className={claseInput}>
          <option value="">Sin campaña / no sé</option>
          {campanas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <details className="mt-2">
          <summary className="cursor-pointer text-sm text-marca">Detectar por el primer mensaje del chat</summary>
          <textarea
            rows={2}
            placeholder="Pega aquí el primer mensaje que escribió el cliente"
            className={`${claseInput} mt-2 text-sm`}
            onChange={(e) => {
              const c = detectarCampana(e.target.value, campanas);
              setDetectada(c ? c.nombre : e.target.value.trim() ? "" : null);
              if (c) setCampana(c.id);
            }}
          />
          {detectada === "" && <p className="mt-1 text-xs text-gray-500">No coincide con el mensaje de ninguna campaña.</p>}
          {detectada && <p className="mt-1 text-xs text-emerald-700">Campaña detectada: {detectada}</p>}
        </details>
      </div>

      <div>
        <span className="mb-1 block text-sm font-medium text-gray-700">Equipo</span>
        <input type="hidden" name="tipo_equipo" value={equipo} />
        <div className="grid grid-cols-3 gap-2">
          {EQUIPOS.map((e) => (
            <button
              key={e.valor}
              type="button"
              onClick={() => setEquipo(e.valor)}
              aria-pressed={equipo === e.valor}
              className={`rounded-xl border px-3 py-3 font-medium ${equipo === e.valor ? "border-marca bg-marca-claro text-marca" : "border-gray-300 bg-white text-gray-700"}`}
            >
              {e.nombre}
            </button>
          ))}
        </div>
      </div>

      <div>
        <Etiqueta htmlFor="problema">Problema</Etiqueta>
        <textarea
          id="problema"
          name="problema"
          required
          rows={3}
          placeholder="Ej: Lavadora Samsung no centrifuga"
          defaultValue={v.problema}
          className={claseInput}
        />
      </div>

      <details className="rounded-xl bg-gray-50 p-3" open={Boolean(v.barrio || v.direccion || v.notas)}>
        <summary className="cursor-pointer text-sm font-medium text-gray-700">Más datos (barrio, dirección, notas)</summary>
        <div className="mt-3 space-y-3">
          <div>
            <Etiqueta htmlFor="barrio" opcional>Barrio</Etiqueta>
            <input id="barrio" name="barrio" defaultValue={v.barrio} className={claseInput} />
          </div>
          <div>
            <Etiqueta htmlFor="direccion" opcional>Dirección</Etiqueta>
            <input id="direccion" name="direccion" defaultValue={v.direccion} className={claseInput} />
          </div>
          <div>
            <Etiqueta htmlFor="notas" opcional>Notas del cliente</Etiqueta>
            <textarea id="notas" name="notas" rows={2} defaultValue={v.notas} className={claseInput} />
          </div>
        </div>
      </details>

      <MensajeError error={estado.error} />
      <button type="submit" disabled={enviando} className={`${claseBoton} w-full bg-acento py-4 text-lg active:bg-acento`}>
        {enviando ? "Guardando…" : "Guardar lead"}
      </button>
    </form>
  );
}
