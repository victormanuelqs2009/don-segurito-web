"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { ETAPAS, EQUIPOS, ETAPAS_TECNICO, formatoCOP, formatoFechaHora } from "@/lib/formato";
import type { OrdenLista } from "@/lib/consultas";
import type { Etapa } from "@/lib/tipos";
import { IconoEquipo, InsigniaEtapa, PuntoTecnico, Vacio } from "@/components/ui";
import { Icono } from "@/components/icono";
import { moverEtapa } from "./actions";

function Tarjeta({ o, esAdmin, arrastrable, conEtapa }: { o: OrdenLista; esAdmin: boolean; arrastrable?: boolean; conEtapa?: boolean }) {
  return (
    <Link
      href={`/ordenes/${o.id}`}
      draggable={arrastrable}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", o.id)}
      className={`tarjeta pulsable block p-3.5 hover:shadow-md ${arrastrable ? "cursor-grab active:cursor-grabbing" : ""}`}
    >
      <div className="flex items-start gap-3">
        {!arrastrable && <IconoEquipo tipo={o.tipo_equipo} />}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate font-bold text-gray-900">{o.clientes?.nombre ?? "Cliente"}</p>
            <span className="shrink-0 text-xs font-semibold text-gray-500">#{o.numero}</span>
          </div>
          <p className="truncate text-sm text-gray-600">
            {EQUIPOS[o.tipo_equipo]} · {o.equipo_o_problema}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-500">
            {conEtapa && <InsigniaEtapa etapa={o.etapa} />}
            {o.fecha_revision && ["revision_agendada", "lead_nuevo"].includes(o.etapa) && (
              <span className="flex items-center gap-1 font-medium text-gray-600">
                <Icono nombre="calendario" className="h-3.5 w-3.5" /> {formatoFechaHora(o.fecha_revision)}
              </span>
            )}
            {o.total_cobrado > 0 && ["cotizado", "reparacion_aprobada", "terminado", "cobrado"].includes(o.etapa) && (
              <span className="font-bold text-gray-800 tabular-nums">{formatoCOP(o.total_cobrado)}</span>
            )}
            {esAdmin &&
              (o.tecnicos ? (
                <span className="flex items-center gap-1">
                  <PuntoTecnico color={o.tecnicos.color} />
                  {o.tecnicos.nombre}
                </span>
              ) : (
                <span className="font-semibold text-amber-700">Sin técnico</span>
              ))}
            {o.clientes?.barrio && <span>{o.clientes.barrio}</span>}
          </div>
        </div>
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
    return <Vacio texto="No hay órdenes para mostrar." icono="ordenes" />;
  }

  return (
    <div>
      {error && (
        <p role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
          {error}
        </p>
      )}

      {/* Celular: filtro por etapa y lista */}
      <div className={esAdmin ? "lg:hidden" : ""}>
        <div className="sin-barra -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Etapas">
          {etapasVisibles.map((e) => (
            <button
              key={e.valor}
              type="button"
              onClick={() => setFiltro(e.valor)}
              role="tab"
              aria-selected={filtro === e.valor}
              className={`min-h-10 shrink-0 rounded-full px-3.5 text-sm font-semibold ${filtro === e.valor ? "bg-tinta text-white shadow-md" : "bg-white text-gray-700 shadow-sm hover:bg-gray-50"}`}
            >
              {e.nombre} <span className="ml-0.5 tabular-nums opacity-60">{conteo(e.valor)}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFiltro("todas")}
            role="tab"
            aria-selected={filtro === "todas"}
            className={`min-h-10 shrink-0 rounded-full px-3.5 text-sm font-semibold ${filtro === "todas" ? "bg-tinta text-white shadow-md" : "bg-white text-gray-700 shadow-sm hover:bg-gray-50"}`}
          >
            Todas <span className="ml-0.5 tabular-nums opacity-60">{optimistas.length}</span>
          </button>
        </div>
        <ul className="space-y-2.5">
          {optimistas
            .filter((o) => filtro === "todas" || o.etapa === filtro)
            .map((o) => (
              <li key={o.id}>
                <Tarjeta o={o} esAdmin={esAdmin} conEtapa={filtro === "todas"} />
              </li>
            ))}
        </ul>
      </div>

      {/* Computador (admin): tablero kanban, arrastrar para cambiar de etapa */}
      {esAdmin && (
        <div className={`hidden gap-3 overflow-x-auto pb-4 transition-opacity lg:flex ${pendiente ? "opacity-80" : ""}`}>
          {etapasVisibles.map((e) => (
            <div
              key={e.valor}
              onDragOver={(ev) => ev.preventDefault()}
              onDrop={(ev) => {
                ev.preventDefault();
                soltar(e.valor, ev.dataTransfer.getData("text/plain"));
              }}
              className="flex w-72 shrink-0 flex-col rounded-2xl bg-gray-200/50 p-2.5 ring-1 ring-gray-200/70"
            >
              <div className="mb-2.5 flex items-center justify-between px-1">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${e.color}`}>{e.nombre}</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-gray-600 shadow-sm tabular-nums">{conteo(e.valor)}</span>
              </div>
              <div className="flex min-h-24 flex-col gap-2.5">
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
