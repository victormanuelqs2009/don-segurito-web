"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { etapaInfo, formatoCOP, formatoFechaHora, formatoPorcentaje, PLATAFORMAS } from "@/lib/formato";
import type { Etapa, Plataforma } from "@/lib/tipos";
import { MensajeError } from "@/components/ui";
import { vincularMeta } from "./actions";

export type FilaCampana = {
  campana_id: string | null;
  nombre: string;
  plataforma: Plataforma | null;
  activa: boolean | null;
  leads: number;
  cobradas: number;
  ingresos: number;
  utilidad_ordenes: number;
  pauta: number;
  conversaciones: number;
};

export type NivelMeta = "campaign" | "adset" | "ad";

export type FilaMeta = {
  meta_id: string;
  nombre: string | null;
  campana_meta_nombre: string | null;
  conjunto_nombre: string | null;
  inversion: number;
  dias: number;
  impresiones: number;
  clics: number;
  conversaciones: number;
  alcance: number | null;
  campana_id: string | null;
  campana_heredada_id: string | null;
};

export type Venta = {
  id: string;
  numero: number;
  fecha_cobro: string;
  total_cobrado: number;
  clientes: { nombre: string } | null;
  campanas: { nombre: string } | null;
  tecnicos: { nombre: string } | null;
};

export type Lead = {
  id: string;
  numero: number;
  created_at: string;
  etapa: Etapa;
  clientes: { nombre: string } | null;
  campanas: { nombre: string } | null;
};

type Columna<T> = {
  titulo: string;
  valor: (f: T) => string | number | null;
  mostrar?: (f: T) => React.ReactNode;
  numero?: boolean;
  total?: (filas: T[]) => string;
  ayuda?: string;
};

// ---------- utilidades ----------

const n = (v: number | string | null | undefined) => Number(v ?? 0);
const div = (a: number, b: number) => (a && b ? a / b : null);
const cop = (v: number | null) => (v === null ? "—" : formatoCOP(Math.round(v)));
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(2).replace(".", ",")}%` : "—");
const roas = (ingresos: number, pauta: number) => (pauta ? `${(ingresos / pauta).toFixed(1).replace(".", ",")}x` : "—");
const sumar = <T,>(filas: T[], f: (x: T) => number) => filas.reduce((s, x) => s + f(x), 0);

function descargarCsv(nombre: string, columnas: { titulo: string; valor: (f: never) => string | number | null }[], filas: unknown[]) {
  const celda = (v: string | number | null) => {
    if (v === null || v === undefined) return "";
    const t = typeof v === "number" ? String(Math.round(v * 100) / 100).replace(".", ",") : String(v);
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const lineas = [columnas.map((c) => celda(c.titulo)).join(";")];
  for (const f of filas) lineas.push(columnas.map((c) => celda(c.valor(f as never))).join(";"));
  const blob = new Blob(["﻿" + lineas.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

function Tabla<T>({
  columnas,
  filas,
  clave,
  vacio,
  conTotal,
}: {
  columnas: Columna<T>[];
  filas: T[];
  clave: (f: T) => string;
  vacio: string;
  conTotal?: boolean;
}) {
  const [orden, setOrden] = useState<{ i: number; asc: boolean } | null>(null);
  const ordenadas = useMemo(() => {
    if (!orden) return filas;
    const c = columnas[orden.i];
    return [...filas].sort((a, b) => {
      const x = c.valor(a);
      const y = c.valor(b);
      const r = typeof x === "number" || typeof y === "number" ? n(x) - n(y) : String(x ?? "").localeCompare(String(y ?? ""), "es");
      return orden.asc ? r : -r;
    });
  }, [filas, columnas, orden]);

  if (!filas.length) return <p className="py-4 text-sm text-gray-500">{vacio}</p>;

  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
            {columnas.map((c, i) => (
              <th key={c.titulo} className={`px-2 py-2 first:pl-0 ${c.numero ? "text-right" : ""}`} title={c.ayuda}>
                <button
                  type="button"
                  className="whitespace-nowrap uppercase"
                  onClick={() => setOrden((o) => ({ i, asc: o?.i === i ? !o.asc : !c.numero }))}
                >
                  {c.titulo}
                  <span className="text-gray-300">{orden?.i === i ? (orden.asc ? " ↑" : " ↓") : " ↕"}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {ordenadas.map((f) => (
            <tr key={clave(f)}>
              {columnas.map((c) => (
                <td key={c.titulo} className={`px-2 py-2 align-top first:pl-0 ${c.numero ? "text-right tabular-nums" : ""}`}>
                  {c.mostrar ? c.mostrar(f) : (c.valor(f) ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {conTotal && (
          <tfoot>
            <tr className="border-t border-gray-200 bg-gray-50 font-semibold">
              {columnas.map((c, i) => (
                <td key={c.titulo} className={`px-2 py-2 first:pl-2 ${c.numero ? "text-right tabular-nums" : ""}`}>
                  {i === 0 ? "Total" : (c.total?.(filas) ?? "")}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

// ---------- componente principal ----------

const NIVELES: { valor: NivelMeta; nombre: string }[] = [
  { valor: "campaign", nombre: "Campaña" },
  { valor: "adset", nombre: "Conjunto" },
  { valor: "ad", nombre: "Anuncio" },
];

export function Resultados({
  mes,
  campanas,
  meta,
  ventas,
  leads,
  opciones,
  metaConectado,
}: {
  mes: string;
  campanas: FilaCampana[];
  meta: Record<NivelMeta, FilaMeta[]>;
  ventas: Venta[];
  leads: Lead[];
  opciones: { id: string; nombre: string }[];
  metaConectado: boolean;
}) {
  const [pestana, setPestana] = useState<"rendimiento" | "ventas" | "leads">("rendimiento");
  const [vista, setVista] = useState<"app" | NivelMeta>("app");
  const [buscar, setBuscar] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [vinculando, startVincular] = useTransition();

  const nombreCampana = useMemo(() => new Map(opciones.map((o) => [o.id, o.nombre])), [opciones]);
  const coincide = (...textos: (string | null | undefined)[]) => {
    const q = buscar.trim().toLowerCase();
    return !q || textos.some((t) => t?.toLowerCase().includes(q));
  };

  // --- Rendimiento por campaña de la app ---
  const colsApp: Columna<FilaCampana>[] = [
    {
      titulo: "Campaña",
      valor: (f) => f.nombre,
      mostrar: (f) => (
        <div>
          <p className="font-medium text-gray-900">{f.campana_id ? f.nombre : "Sin campaña / sin vincular"}</p>
          <p className="text-xs text-gray-500">
            {f.plataforma ? PLATAFORMAS[f.plataforma] : "Leads sin campaña y pauta de Meta sin vincular"}
            {f.activa === false ? " · inactiva" : ""}
          </p>
        </div>
      ),
    },
    { titulo: "Inversión", numero: true, valor: (f) => n(f.pauta), mostrar: (f) => formatoCOP(n(f.pauta)), total: (r) => formatoCOP(sumar(r, (f) => n(f.pauta))) },
    {
      titulo: "Conversaciones",
      ayuda: "Conversaciones de WhatsApp/Messenger que Meta dice que iniciaron sus anuncios",
      numero: true,
      valor: (f) => n(f.conversaciones),
      total: (r) => String(sumar(r, (f) => n(f.conversaciones))),
    },
    {
      titulo: "Costo/conv.",
      ayuda: "Inversión ÷ conversaciones (según Meta)",
      numero: true,
      valor: (f) => div(n(f.pauta), n(f.conversaciones)),
      mostrar: (f) => cop(div(n(f.pauta), n(f.conversaciones))),
      total: (r) => cop(div(sumar(r, (f) => n(f.pauta)), sumar(r, (f) => n(f.conversaciones)))),
    },
    { titulo: "Leads", ayuda: "Órdenes creadas en la app", numero: true, valor: (f) => f.leads, total: (r) => String(sumar(r, (f) => f.leads)) },
    {
      titulo: "CPL",
      ayuda: "Costo por lead = inversión ÷ leads",
      numero: true,
      valor: (f) => div(n(f.pauta), f.leads),
      mostrar: (f) => cop(div(n(f.pauta), f.leads)),
      total: (r) => cop(div(sumar(r, (f) => n(f.pauta)), sumar(r, (f) => f.leads))),
    },
    { titulo: "Ventas", numero: true, valor: (f) => f.cobradas, total: (r) => String(sumar(r, (f) => f.cobradas)) },
    {
      titulo: "Cierre",
      ayuda: "Ventas ÷ leads",
      numero: true,
      valor: (f) => div(f.cobradas, f.leads),
      mostrar: (f) => formatoPorcentaje(f.cobradas, f.leads),
      total: (r) => formatoPorcentaje(sumar(r, (f) => f.cobradas), sumar(r, (f) => f.leads)),
    },
    {
      titulo: "Costo/venta",
      ayuda: "Inversión ÷ ventas",
      numero: true,
      valor: (f) => div(n(f.pauta), f.cobradas),
      mostrar: (f) => cop(div(n(f.pauta), f.cobradas)),
      total: (r) => cop(div(sumar(r, (f) => n(f.pauta)), sumar(r, (f) => f.cobradas))),
    },
    { titulo: "Ingresos", numero: true, valor: (f) => n(f.ingresos), mostrar: (f) => formatoCOP(n(f.ingresos)), total: (r) => formatoCOP(sumar(r, (f) => n(f.ingresos))) },
    {
      titulo: "Utilidad",
      ayuda: "Utilidad de las órdenes (sin repuestos ni comisiones) menos la inversión",
      numero: true,
      valor: (f) => n(f.utilidad_ordenes) - n(f.pauta),
      mostrar: (f) => {
        const u = n(f.utilidad_ordenes) - n(f.pauta);
        return <span className={u < 0 ? "text-red-600" : ""}>{formatoCOP(u)}</span>;
      },
      total: (r) => formatoCOP(sumar(r, (f) => n(f.utilidad_ordenes) - n(f.pauta))),
    },
    {
      titulo: "ROAS",
      ayuda: "Ingresos ÷ inversión",
      numero: true,
      valor: (f) => div(n(f.ingresos), n(f.pauta)),
      mostrar: (f) => <Roas ingresos={n(f.ingresos)} pauta={n(f.pauta)} />,
      total: (r) => roas(sumar(r, (f) => n(f.ingresos)), sumar(r, (f) => n(f.pauta))),
    },
  ];
  const filasApp = campanas.filter((f) => (f.leads || f.cobradas || n(f.pauta) || n(f.conversaciones)) && coincide(f.nombre));

  // --- Rendimiento por campaña / conjunto / anuncio de Meta ---
  const nivel = vista === "app" ? "campaign" : vista;
  const vincular = (metaId: string, campanaId: string) =>
    startVincular(async () => {
      const r = await vincularMeta(nivel, metaId, campanaId || null);
      setError(r.error ?? null);
    });
  const colsMeta: Columna<FilaMeta>[] = [
    {
      titulo: NIVELES.find((x) => x.valor === nivel)!.nombre,
      valor: (f) => f.nombre,
      mostrar: (f) => (
        <div className="max-w-[320px]">
          <p className="font-medium text-gray-900">{f.nombre ?? f.meta_id}</p>
          {(f.campana_meta_nombre || f.conjunto_nombre) && (
            <p className="text-xs text-gray-500">{[f.campana_meta_nombre, f.conjunto_nombre].filter(Boolean).join(" › ")}</p>
          )}
        </div>
      ),
    },
    { titulo: "Inversión", numero: true, valor: (f) => n(f.inversion), mostrar: (f) => formatoCOP(n(f.inversion)), total: (r) => formatoCOP(sumar(r, (f) => n(f.inversion))) },
    {
      titulo: "Alcance",
      ayuda: "Personas únicas que vieron los anuncios en el mes",
      numero: true,
      valor: (f) => f.alcance,
      mostrar: (f) => (f.alcance === null ? "—" : f.alcance.toLocaleString("es-CO")),
    },
    { titulo: "Impresiones", numero: true, valor: (f) => n(f.impresiones), mostrar: (f) => n(f.impresiones).toLocaleString("es-CO"), total: (r) => sumar(r, (f) => n(f.impresiones)).toLocaleString("es-CO") },
    { titulo: "Clics", numero: true, valor: (f) => n(f.clics), mostrar: (f) => n(f.clics).toLocaleString("es-CO"), total: (r) => sumar(r, (f) => n(f.clics)).toLocaleString("es-CO") },
    {
      titulo: "CTR",
      ayuda: "Clics ÷ impresiones",
      numero: true,
      valor: (f) => div(n(f.clics), n(f.impresiones)),
      mostrar: (f) => pct(n(f.clics), n(f.impresiones)),
      total: (r) => pct(sumar(r, (f) => n(f.clics)), sumar(r, (f) => n(f.impresiones))),
    },
    {
      titulo: "Conversaciones",
      ayuda: "Conversaciones de mensajes iniciadas (WhatsApp/Messenger)",
      numero: true,
      valor: (f) => n(f.conversaciones),
      mostrar: (f) => <span className="font-semibold">{n(f.conversaciones)}</span>,
      total: (r) => String(sumar(r, (f) => n(f.conversaciones))),
    },
    {
      titulo: "Costo/conv.",
      ayuda: "Inversión ÷ conversaciones",
      numero: true,
      valor: (f) => div(n(f.inversion), n(f.conversaciones)),
      mostrar: (f) => cop(div(n(f.inversion), n(f.conversaciones))),
      total: (r) => cop(div(sumar(r, (f) => n(f.inversion)), sumar(r, (f) => n(f.conversaciones)))),
    },
    {
      titulo: "Vinculada a (campaña de la app)",
      valor: (f) => (f.campana_id ? nombreCampana.get(f.campana_id) : null) ?? null,
      mostrar: (f) => (
        <div className="min-w-[220px]">
          <select
            aria-label={`Vincular ${f.nombre ?? f.meta_id}`}
            className="w-full rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm"
            value={f.campana_id ?? ""}
            disabled={vinculando}
            onChange={(e) => vincular(f.meta_id, e.target.value)}
          >
            <option value="">
              {f.campana_heredada_id ? `Igual que arriba (${nombreCampana.get(f.campana_heredada_id) ?? "…"})` : "Sin vincular"}
            </option>
            {opciones.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </select>
          {!f.campana_id && !f.campana_heredada_id && <p className="mt-0.5 text-xs text-amber-700">Su inversión no cuenta en ninguna campaña</p>}
        </div>
      ),
    },
  ];
  const filasMeta = meta[nivel].filter((f) => coincide(f.nombre, f.campana_meta_nombre, f.conjunto_nombre));

  // --- Ventas y leads ---
  const colsVentas: Columna<Venta>[] = [
    { titulo: "Orden", valor: (f) => f.numero, mostrar: (f) => <Link href={`/ordenes/${f.id}`} className="font-medium text-marca">#{f.numero}</Link> },
    { titulo: "Cobrada", valor: (f) => f.fecha_cobro, mostrar: (f) => formatoFechaHora(f.fecha_cobro) },
    { titulo: "Cliente", valor: (f) => f.clientes?.nombre ?? null },
    { titulo: "Campaña", valor: (f) => f.campanas?.nombre ?? "Sin campaña" },
    { titulo: "Técnico", valor: (f) => f.tecnicos?.nombre ?? null },
    { titulo: "Total", numero: true, valor: (f) => f.total_cobrado, mostrar: (f) => formatoCOP(f.total_cobrado), total: (r) => formatoCOP(sumar(r, (f) => f.total_cobrado)) },
  ];
  const filasVentas = ventas.filter((f) => coincide(f.clientes?.nombre, f.campanas?.nombre, f.tecnicos?.nombre, String(f.numero)));

  const colsLeads: Columna<Lead>[] = [
    { titulo: "Orden", valor: (f) => f.numero, mostrar: (f) => <Link href={`/ordenes/${f.id}`} className="font-medium text-marca">#{f.numero}</Link> },
    { titulo: "Creado", valor: (f) => f.created_at, mostrar: (f) => formatoFechaHora(f.created_at) },
    { titulo: "Cliente", valor: (f) => f.clientes?.nombre ?? null },
    { titulo: "Campaña", valor: (f) => f.campanas?.nombre ?? "Sin campaña" },
    {
      titulo: "Etapa",
      valor: (f) => etapaInfo(f.etapa).nombre,
      mostrar: (f) => <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${etapaInfo(f.etapa).color}`}>{etapaInfo(f.etapa).nombre}</span>,
    },
  ];
  const filasLeads = leads.filter((f) => coincide(f.clientes?.nombre, f.campanas?.nombre, String(f.numero)));

  const exportar = () => {
    const quitar = <T,>(cols: Columna<T>[]) => cols.map((c) => ({ titulo: c.titulo, valor: c.valor as (f: never) => string | number | null }));
    if (pestana === "ventas") return descargarCsv(`ventas-${mes}.csv`, quitar(colsVentas), filasVentas);
    if (pestana === "leads") return descargarCsv(`leads-${mes}.csv`, quitar(colsLeads), filasLeads);
    if (vista === "app") return descargarCsv(`rendimiento-campanas-${mes}.csv`, quitar(colsApp), filasApp);
    const cols = [
      { titulo: "Campaña Meta", valor: (f: FilaMeta) => f.campana_meta_nombre ?? (nivel === "campaign" ? f.nombre : null) },
      { titulo: "Conjunto", valor: (f: FilaMeta) => (nivel === "adset" ? f.nombre : f.conjunto_nombre) },
      { titulo: "Anuncio", valor: (f: FilaMeta) => (nivel === "ad" ? f.nombre : null) },
      { titulo: "Id Meta", valor: (f: FilaMeta) => f.meta_id },
      { titulo: "Inversión", valor: (f: FilaMeta) => n(f.inversion) },
      { titulo: "Alcance", valor: (f: FilaMeta) => f.alcance },
      { titulo: "Impresiones", valor: (f: FilaMeta) => n(f.impresiones) },
      { titulo: "Clics", valor: (f: FilaMeta) => n(f.clics) },
      { titulo: "Conversaciones", valor: (f: FilaMeta) => n(f.conversaciones) },
      { titulo: "Costo por conversación", valor: (f: FilaMeta) => div(n(f.inversion), n(f.conversaciones)) },
      { titulo: "Vinculada a", valor: (f: FilaMeta) => nombreCampana.get(f.campana_id ?? f.campana_heredada_id ?? "") ?? "" },
    ];
    descargarCsv(`meta-${nivel}-${mes}.csv`, quitar(cols as Columna<FilaMeta>[]), filasMeta);
  };

  const claseTab = (activa: boolean) =>
    `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold ${activa ? "bg-marca text-white shadow-sm" : "text-gray-600 active:bg-gray-100"}`;

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-xl bg-gray-100 p-1" role="tablist">
          <button type="button" role="tab" aria-selected={pestana === "rendimiento"} className={claseTab(pestana === "rendimiento")} onClick={() => setPestana("rendimiento")}>
            Rendimiento
          </button>
          <button type="button" role="tab" aria-selected={pestana === "ventas"} className={claseTab(pestana === "ventas")} onClick={() => setPestana("ventas")}>
            Ventas · {ventas.length}
          </button>
          <button type="button" role="tab" aria-selected={pestana === "leads"} className={claseTab(pestana === "leads")} onClick={() => setPestana("leads")}>
            Leads · {leads.length}
          </button>
        </div>
        <div className="flex flex-1 items-center justify-end gap-2">
          <input
            type="search"
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="Buscar…"
            aria-label="Buscar"
            className="w-full max-w-[220px] rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
          />
          <button type="button" onClick={exportar} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 active:bg-gray-50">
            ⬇ CSV
          </button>
        </div>
      </div>

      {pestana === "rendimiento" && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
              {vista === "app" ? "Por campaña de la app" : "Inversión en Meta"}
            </h2>
            <div className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1">
              <button type="button" className={claseTab(vista === "app")} onClick={() => setVista("app")}>
                Campañas de la app
              </button>
              {NIVELES.map((x) => (
                <button key={x.valor} type="button" className={claseTab(vista === x.valor)} onClick={() => setVista(x.valor)}>
                  Meta: {x.nombre}
                </button>
              ))}
            </div>
          </div>

          {vista === "app" ? (
            <>
              <Tabla columnas={colsApp} filas={filasApp} clave={(f) => f.campana_id ?? "sin"} vacio="No hay leads, ventas ni inversión este mes." conTotal />
              <p className="mt-3 text-xs text-gray-500">
                Conversaciones y costo por conversación vienen de Meta; leads y ventas, de las órdenes de la app. La inversión de Meta llega a cada campaña según lo que vincules en
                “Meta: Campaña / Conjunto / Anuncio”. ROAS = ingresos ÷ inversión (verde ≥ 3x, ámbar 1–3x, rojo &lt; 1x).
              </p>
            </>
          ) : (
            <>
              <MensajeError error={error} />
              <Tabla
                columnas={colsMeta}
                filas={filasMeta}
                clave={(f) => f.meta_id}
                vacio={metaConectado ? "Meta no reporta inversión este mes." : "Meta Ads no está conectado todavía."}
                conTotal
              />
              <p className="mt-3 text-xs text-gray-500">
                Cada campaña nueva de Meta se crea y se vincula sola con una campaña de la app del mismo nombre. Solo cambia “Vinculada a” si
                quieres separar anuncios de una misma campaña (por ejemplo lavadoras y neveras). “Igual que arriba” usa el vínculo de su conjunto o campaña. El alcance aparece cuando ves un mes completo.
              </p>
            </>
          )}
        </>
      )}

      {pestana === "ventas" && (
        <Tabla columnas={colsVentas} filas={filasVentas} clave={(f) => f.id} vacio="No hay órdenes cobradas este mes." conTotal />
      )}
      {pestana === "leads" && <Tabla columnas={colsLeads} filas={filasLeads} clave={(f) => f.id} vacio="No hay leads este mes." />}
    </section>
  );
}

function Roas({ ingresos, pauta }: { ingresos: number; pauta: number }) {
  if (!pauta) return <span className="text-gray-400">—</span>;
  const r = ingresos / pauta;
  const color = r >= 3 ? "bg-emerald-100 text-emerald-800" : r >= 1 ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-700";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${color}`}>{roas(ingresos, pauta)}</span>;
}
