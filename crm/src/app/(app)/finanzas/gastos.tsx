"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { formatoCOP } from "@/lib/formato";
import type { Campana } from "@/lib/tipos";
import { claseBoton, claseInput, Etiqueta, MensajeError, MensajeOk } from "@/components/ui";
import { Icono } from "@/components/icono";
import { borrarGasto, crearGasto, type EstadoGasto } from "./actions";

export type Gasto = {
  id: string;
  fecha: string;
  categoria: "pauta" | "transporte" | "herramientas" | "otros";
  valor: number;
  nota: string | null;
  origen: "manual" | "meta_api";
  campanas: { nombre: string } | null;
};

const NOMBRES: Record<Gasto["categoria"], string> = {
  pauta: "Pauta",
  transporte: "Transporte",
  herramientas: "Herramientas",
  otros: "Otros",
};

/** Junta los gastos automáticos de Meta (uno por día) en una línea por campaña. */
function agrupar(gastos: Gasto[]): (Gasto & { dias?: number })[] {
  const meta = new Map<string, Gasto & { dias: number; desde: string }>();
  const resto: (Gasto & { dias?: number })[] = [];
  for (const g of gastos) {
    if (g.origen !== "meta_api") {
      resto.push(g);
      continue;
    }
    const clave = g.campanas?.nombre ?? "";
    const actual = meta.get(clave);
    if (actual) {
      actual.valor += g.valor;
      actual.dias += 1;
      if (g.fecha > actual.fecha) actual.fecha = g.fecha;
      if (g.fecha < actual.desde) actual.desde = g.fecha;
    } else {
      meta.set(clave, { ...g, id: `meta-${clave}`, dias: 1, desde: g.fecha });
    }
  }
  const agrupados = [...meta.values()].map((g) => ({ ...g, fecha: g.desde === g.fecha ? g.fecha : `${g.desde} a ${g.fecha}` }));
  return [...agrupados, ...resto];
}

export function Gastos({ gastos: todos, campanas, fechaSugerida }: { gastos: Gasto[]; campanas: Campana[]; fechaSugerida: string }) {
  const gastos = agrupar(todos);
  const [estado, accion, enviando] = useActionState<EstadoGasto, FormData>(crearGasto, {});
  const [categoria, setCategoria] = useState<Gasto["categoria"]>("pauta");
  const [error, setError] = useState<string | null>(null);
  const [, startBorrar] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  return (
    <div className="space-y-4">
      {gastos.length ? (
        <ul className="divide-y divide-gray-100">
          {gastos.map((g) => (
            <li key={g.id} className="flex items-start justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="font-medium text-gray-900">
                  {NOMBRES[g.categoria]}
                  {g.campanas ? ` · ${g.campanas.nombre}` : ""}
                </p>
                <p className="truncate text-xs text-gray-500">
                  {g.fecha}
                  {g.nota ? ` · ${g.nota}` : ""}
                  {g.origen === "meta_api" ? ` · Meta (automático)${g.dias && g.dias > 1 ? `, ${g.dias} días` : ""}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-semibold text-gray-900">{formatoCOP(g.valor)}</span>
                {g.origen === "manual" && (
                  <button
                    type="button"
                    aria-label="Borrar gasto"
                    onClick={() =>
                      startBorrar(async () => {
                        const r = await borrarGasto(g.id);
                        setError(r.error ?? null);
                      })
                    }
                    className="-mr-2 grid h-10 w-10 place-items-center rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-600 active:bg-rose-50"
                  >
                    <Icono nombre="basura" className="h-5 w-5" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-500">Sin gastos este mes.</p>
      )}
      <MensajeError error={error} />

      <details className="rounded-xl border border-dashed border-gray-300 p-3">
        <summary className="cursor-pointer font-semibold text-marca">+ Registrar gasto</summary>
        <form
          ref={form}
          action={async (fd) => {
            await accion(fd);
            form.current?.reset();
            setCategoria("pauta");
          }}
          className="mt-3 space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Etiqueta htmlFor="g-fecha">Fecha</Etiqueta>
              <input id="g-fecha" name="fecha" type="date" defaultValue={fechaSugerida} className={claseInput} />
            </div>
            <div>
              <Etiqueta htmlFor="g-valor">Valor</Etiqueta>
              <input id="g-valor" name="valor" inputMode="numeric" placeholder="$" className={claseInput} />
            </div>
          </div>
          <div>
            <Etiqueta htmlFor="g-cat">Categoría</Etiqueta>
            <select
              id="g-cat"
              name="categoria"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as Gasto["categoria"])}
              className={claseInput}
            >
              {Object.entries(NOMBRES).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          {categoria === "pauta" && (
            <div>
              <Etiqueta htmlFor="g-camp">Campaña</Etiqueta>
              <select id="g-camp" name="campana_id" defaultValue="" className={claseInput}>
                <option value="" disabled>
                  Elige la campaña…
                </option>
                {campanas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <Etiqueta htmlFor="g-nota" opcional>Nota</Etiqueta>
            <input id="g-nota" name="nota" className={claseInput} />
          </div>
          <MensajeError error={estado.error} />
          <MensajeOk texto={estado.ok} />
          <button disabled={enviando} className={`${claseBoton} w-full`}>
            {enviando ? "Guardando…" : "Guardar gasto"}
          </button>
        </form>
      </details>
    </div>
  );
}
