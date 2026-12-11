"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { ETAPAS, EQUIPOS, ETAPAS_TECNICO, formatoCOP, formatoFechaHora } from "@/lib/formato";
import type { OrdenLista } from "@/lib/consultas";
import type { Etapa } from "@/lib/tipos";
import { InsigniaEtapa, PuntoTecnico } from "@/components/ui";
import { moverEtapa } from "./actions";

function Tarjeta({ o, esAdmin, arrastrable }: { o: OrdenLista; esAdmin: boolean; arrastrable?: boolean }) {
  return (
    <Link
      href={`/ordenes/${o.id}`}
      draggable={arrastrable}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", o.id)}
      className="block rounded-xl border border-gray-200 bg-white p-3 shadow-sm hover:border-marca/40"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="truncate font-semibold text-gray-900">{o.clientes?.nombre ?? "Cliente"}</p>
        <span className="shrink-0 text-xs text-gray-400">#{o.numero}</span>
      </div>
      <p className="truncate text-sm text-gray-600">
        {EQUIPOS[o.tipo_equipo]} · {o.equipo_o_problema}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
        {o.fecha_revision && ["revision_agendada", "lead_nuevo"].includes(o.etapa) && <span>📅 {formatoFechaHora(o.fecha_revision)}</span>}
        {o.total_cobrado > 0 && ["cotizado", "reparacion_aprobada", "terminado", "cobrado"].includes(o.etapa) && (
          <span className="font-medium text-gray-700">{formatoCOP(o.total_cobrado)}</span>
        )}
        {esAdmin &&
          (o.tecnicos ? (
            <span className="flex items-center gap-1">
              <PuntoTecnico color={o.tecnicos.color} />
              {o.tecnicos.nombre}
            </span>
          ) : (
            <span className="text-amber-600">Sin técnico</span>
          ))}
        {o.clientes?.barrio && <span>{o.clientes.barrio}</span>}
      </div>
    </Link>
  );
}

export function TableroOrdenes({ ordenes, esAdmin }: { ordenes: OrdenLista[]; esAdmin: boolean }) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [optimistas, mover] = useOptimistic(ordenes, (estado, { id, etapa }: { id: string; etapa: Etapa }) =>
    estado.map((o) => (o.id === id ? { ...o, etapa } : o)),
  );
  const etapasVisibles = esAdmin ? ETAPAS : ETAPAS.filter((e) => e.valor !== "lead_nuevo");
  const conteo = (etapa: Etapa) => optimistas.filter((o) => o.etapa === etapa).length;
  const primeraConOrdenes = etapasVisibles.find((e) => conteo(e.valor) > 0)?.valor ?? etapasVisibles[0].valor;
  const [filtro, setFiltro] = useState<Etapa | "todas">(primeraConOrdenes);

  function soltar(etapa: Etapa, id: string) {
    const o = optimistas.find((x) => x.id === id);
    if (!o || o.etapa === etapa) return;
    if (etapa === "cobrado" || etapa === "perdido") {
      router.push(`/ordenes/${id}#${etapa === "cobrado" ? "cobro" : "perdida"}`);
      return;
    }
    if (!esAdmin && !ETAPAS_TECNICO.includes(etapa)) return;
    setError(null);
    startTransition(async () => {
      mover({ id, etapa });
      const r = await moverEtapa(id, etapa);
      if (r.error) setError(r.error);
      router.refresh();
    });
  }

  if (!ordenes.length) {
    return <p className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">No hay órdenes para mostrar.</p>;
  }

  return (
    <div>
      {error && <p className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

      {/* Celular: filtro por etapa y lista */}
      <div className={esAdmin ? "lg:hidden" : ""}>
        <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
          {etapasVisibles.map((e) => (
            <button
              key={e.valor}
              type="button"
              onClick={() => setFiltro(e.valor)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ${filtro === e.valor ? "bg-marca text-white" : "bg-white text-gray-700 shadow-sm"}`}
            >
              {e.nombre} <span className="opacity-70">{conteo(e.valor)}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFiltro("todas")}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ${filtro === "todas" ? "bg-marca text-white" : "bg-white text-gray-700 shadow-sm"}`}
          >
            Todas <span className="opacity-70">{optimistas.length}</span>
          </button>
        </div>
        <ul className="space-y-2">
          {optimistas
            .filter((o) => filtro === "todas" || o.etapa === filtro)
            .map((o) => (
              <li key={o.id}>
                <Tarjeta o={o} esAdmin={esAdmin} />
                {filtro === "todas" && (
                  <div className="-mt-1 px-3">
                    <InsigniaEtapa etapa={o.etapa} />
                  </div>
                )}
              </li>
            ))}
        </ul>
      </div>

      {/* Computador (admin): tablero kanban, arrastrar para cambiar de etapa */}
      {esAdmin && (
        <div className={`hidden gap-3 overflow-x-auto pb-4 lg:flex ${pendiente ? "opacity-80" : ""}`}>
          {etapasVisibles.map((e) => (
            <div
              key={e.valor}
              onDragOver={(ev) => ev.preventDefault()}
              onDrop={(ev) => {
                ev.preventDefault();
                soltar(e.valor, ev.dataTransfer.getData("text/plain"));
              }}
              className="flex w-64 shrink-0 flex-col rounded-2xl bg-gray-100 p-2"
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${e.color}`}>{e.nombre}</span>
                <span className="text-xs text-gray-500">{conteo(e.valor)}</span>
              </div>
              <div className="flex min-h-24 flex-col gap-2">
                {optimistas
                  .filter((o) => o.etapa === e.valor)
                  .map((o) => (
                    <Tarjeta key={o.id} o={o} esAdmin arrastrable />
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
