"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EQUIPOS, hoyBogota } from "@/lib/formato";
import type { TipoEquipo } from "@/lib/tipos";
import { claseBoton, claseBotonSecundario, claseInput, MensajeError } from "@/components/ui";
import { Icono } from "@/components/icono";
import { crearOrdenDesdeChat } from "../actions";

type Tipo = "revision" | "reparacion";

const TIPOS: { valor: Tipo; nombre: string; ayuda: string }[] = [
  { valor: "revision", nombre: "Revisión", ayuda: "Se agenda la visita para revisar el equipo." },
  { valor: "reparacion", nombre: "Reparación", ayuda: "El cliente ya aceptó el arreglo." },
];

/** Adivina el equipo por lo que escribió el cliente. */
function equipoDeTexto(t: string): TipoEquipo {
  if (/nevera|refri|congelador|nevec[oó]n/i.test(t)) return "nevera";
  if (/lavadora|lavaseca|secadora/i.test(t)) return "lavadora";
  return "lavadora";
}

export type DatosOrden = {
  conversacionId: string;
  textoCliente: string;
  barrio: string;
  direccion: string;
  tecnicos: { id: string; nombre: string }[];
};

/** Botón "Orden" del chat: abre el formulario para crear la orden del contacto. */
export function CrearOrden(p: DatosOrden) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-acento px-2.5 text-sm sm:px-3 font-bold text-white hover:bg-acento-oscuro"
      >
        <Icono nombre="mas_circulo" className="h-4 w-4" grosor={2.4} /> Orden
      </button>
      {abierto && <FormularioOrden {...p} onCerrar={() => setAbierto(false)} />}
    </>
  );
}

export function FormularioOrden(p: DatosOrden & { onCerrar: () => void }) {
  const router = useRouter();
  const [tipo, setTipo] = useState<Tipo>("revision");
  const [tipoEquipo, setTipoEquipo] = useState<TipoEquipo>(equipoDeTexto(p.textoCliente));
  const [problema, setProblema] = useState("");
  const [fecha, setFecha] = useState(`${hoyBogota()}T09:00`);
  const [tecnicoId, setTecnicoId] = useState("");
  const [barrio, setBarrio] = useState(p.barrio);
  const [direccion, setDireccion] = useState(p.direccion);
  const [error, setError] = useState<string | null>(null);
  const [guardando, startTransition] = useTransition();

  function guardar() {
    setError(null);
    startTransition(async () => {
      const r = await crearOrdenDesdeChat(p.conversacionId, { tipo, tipoEquipo, problema, fecha, tecnicoId, barrio, direccion });
      if (!r.ok) setError(r.error);
      else router.push(`/ordenes/${r.ordenId}?aviso=orden-desde-chat`);
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center" onClick={p.onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-crear-orden"
        className="safe-bottom max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-5 md:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="titulo-crear-orden" className="mb-3 text-lg font-bold text-gray-900">
          Crear orden
        </h2>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de orden">
            {TIPOS.map((t) => (
              <button
                key={t.valor}
                type="button"
                role="radio"
                aria-checked={tipo === t.valor}
                onClick={() => setTipo(t.valor)}
                className={`rounded-xl border-2 p-2.5 text-left ${tipo === t.valor ? "border-marca bg-marca/5" : "border-gray-200 hover:bg-gray-50"}`}
              >
                <span className="block text-sm font-bold text-gray-900">{t.nombre}</span>
                <span className="block text-xs text-gray-600">{t.ayuda}</span>
              </button>
            ))}
          </div>

          <div>
            <span className="block text-sm font-medium text-gray-700">Equipo</span>
            <div className="mt-1 flex gap-2">
              {(Object.keys(EQUIPOS) as TipoEquipo[]).map((e) => (
                <button
                  key={e}
                  type="button"
                  aria-pressed={tipoEquipo === e}
                  onClick={() => setTipoEquipo(e)}
                  className={`min-h-10 flex-1 rounded-full border text-sm font-semibold ${
                    tipoEquipo === e ? "border-marca bg-marca text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  {EQUIPOS[e]}
                </button>
              ))}
            </div>
          </div>

          <label className="block text-sm font-medium text-gray-700">
            Nota para el técnico <span className="font-normal text-gray-500">(opcional)</span>
            <textarea placeholder="El técnico anota el diagnóstico en la orden" value={problema} onChange={(e) => setProblema(e.target.value)} rows={2} maxLength={500} className={`${claseInput} mt-1`} />
          </label>

          <label className="block text-sm font-medium text-gray-700">
            {tipo === "revision" ? "Fecha y hora de la revisión" : "Fecha y hora de la visita (opcional)"}
            <input type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} className={`${claseInput} mt-1`} />
          </label>

          <label className="block text-sm font-medium text-gray-700">
            Técnico
            <select value={tecnicoId} onChange={(e) => setTecnicoId(e.target.value)} className={`${claseInput} mt-1`}>
              <option value="">Sin asignar</option>
              {p.tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-sm font-medium text-gray-700">
              Barrio
              <input value={barrio} onChange={(e) => setBarrio(e.target.value)} maxLength={80} className={`${claseInput} mt-1`} />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Dirección
              <input value={direccion} onChange={(e) => setDireccion(e.target.value)} maxLength={150} className={`${claseInput} mt-1`} />
            </label>
          </div>

          <MensajeError error={error} />
          <div className="flex gap-2">
            <button type="button" disabled={guardando} onClick={guardar} className={`${claseBoton} flex-1`}>
              {guardando ? "Creando…" : tipo === "revision" ? "Agendar revisión" : "Crear reparación"}
            </button>
            <button type="button" onClick={p.onCerrar} className={claseBotonSecundario}>
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
