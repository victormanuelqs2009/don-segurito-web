"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatoCOP } from "@/lib/formato";

export type Dia = {
  fecha: string;
  inversion: number;
  leads: number;
  revisiones: number;
  ventas: number;
};

// Colores validados (separación para daltonismo); el texto siempre va en gris/negro.
const C = { inversion: "#9cc0ee", leads: "#ef7a1a", revisiones: "#0f9d7a" };

const ALTO_MOVIL = 250;
const ALTO_PC = 330;
const M = { arriba: 12, abajo: 24, izq: 46, der: 30 };

const fmtDia = (f: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", ...o }).format(new Date(`${f}T12:00:00Z`)).replace(".", "");

function compacto(v: number, dinero?: boolean) {
  if (!dinero) return String(Math.round(v));
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(v % 1_000_000 ? 1 : 0).replace(".", ",")} M`;
  if (v >= 1000) return `$${Math.round(v / 1000)} mil`;
  return `$${v}`;
}

/** Escala "bonita": máximo redondeado y 3 líneas guía. */
function escala(max: number, dinero?: boolean) {
  if (max <= 0) return { tope: dinero ? 10000 : 3, pasos: [0, 0.5, 1] };
  const crudo = max / 3;
  const pot = 10 ** Math.floor(Math.log10(crudo));
  const paso = [1, 2, 2.5, 5, 10].map((k) => k * pot).find((p) => p >= crudo) ?? 10 * pot;
  const pasoEntero = dinero ? paso : Math.max(1, Math.ceil(paso));
  const tope = pasoEntero * Math.ceil(max / pasoEntero);
  const n = Math.round(tope / pasoEntero);
  return { tope, pasos: Array.from({ length: n + 1 }, (_, i) => i / n) };
}

/** Si hay muchos días se agrupan por semana para que se lean las barras. */
function agrupar(dias: Dia[]): { puntos: (Dia & { hasta: string })[]; porSemana: boolean } {
  if (dias.length <= 93) return { puntos: dias.map((d) => ({ ...d, hasta: d.fecha })), porSemana: false };
  const puntos: (Dia & { hasta: string })[] = [];
  for (let i = 0; i < dias.length; i += 7) {
    const g = dias.slice(i, i + 7);
    puntos.push({
      fecha: g[0].fecha,
      hasta: g[g.length - 1].fecha,
      inversion: g.reduce((t, d) => t + d.inversion, 0),
      leads: g.reduce((t, d) => t + d.leads, 0),
      revisiones: g.reduce((t, d) => t + d.revisiones, 0),
      ventas: g.reduce((t, d) => t + d.ventas, 0),
    });
  }
  return { puntos, porSemana: true };
}

export function GraficasDiarias({ dias }: { dias: Dia[] }) {
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(0);
  const [foco, setFoco] = useState<number | null>(null);
  const { puntos, porSemana } = useMemo(() => agrupar(dias), [dias]);

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAncho(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = puntos.length;
  const plotW = Math.max(0, ancho - M.izq - M.der);
  const paso = n ? plotW / n : 0;
  const xCentro = (i: number) => M.izq + paso * (i + 0.5);

  // Etiquetas del eje X sin que se monten: cada k puntos
  const cabe = Math.max(1, Math.floor(plotW / 46));
  const cadaK = Math.max(1, Math.ceil(n / cabe));

  function indiceDesde(clientX: number, el: Element) {
    const r = el.getBoundingClientRect();
    const x = clientX - r.left - M.izq;
    if (x < 0 || x > plotW || !paso) return null;
    return Math.min(n - 1, Math.max(0, Math.floor(x / paso)));
  }

  const etiquetaPunto = (p: Dia & { hasta: string }) =>
    porSemana
      ? `Semana del ${fmtDia(p.fecha, { day: "numeric", month: "short" })} al ${fmtDia(p.hasta, { day: "numeric", month: "short" })}`
      : fmtDia(p.fecha, { weekday: "long", day: "numeric", month: "long" });

  const actual = foco !== null ? puntos[foco] : null;

  // Dos escalas: la plata a la izquierda; leads y revisiones (conteos) a la derecha.
  const escPlata = escala(Math.max(0, ...puntos.map((p) => p.inversion)), true);
  const escConteo = escala(Math.max(0, ...puntos.map((p) => Math.max(p.leads, p.revisiones))));
  const ALTO = ancho > 600 ? ALTO_PC : ALTO_MOVIL;
  const altoPlot = ALTO - M.arriba - M.abajo;
  const yPlata = (v: number) => M.arriba + altoPlot * (1 - v / escPlata.tope);
  const yConteo = (v: number) => M.arriba + altoPlot * (1 - v / escConteo.tope);
  const base = M.arriba + altoPlot;
  const anchoBarra = Math.max(1, Math.min(26, paso * 0.62));
  const camino = puntos.map((p, i) => `${i ? "L" : "M"}${xCentro(i).toFixed(1)},${yConteo(p.leads).toFixed(1)}`).join("");
  const totales = puntos.reduce(
    (t, p) => ({ inversion: t.inversion + p.inversion, leads: t.leads + p.leads, revisiones: t.revisiones + p.revisiones }),
    { inversion: 0, leads: 0, revisiones: 0 },
  );
  const radioPunto = Math.max(3.5, Math.min(5, paso * 0.4));

  return (
    <div ref={caja} className="relative">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px]" style={{ background: C.inversion }} />
          <span className="text-gray-600">Inversión</span>
          <b className="font-extrabold text-gray-900 tabular-nums">{formatoCOP(totales.inversion)}</b>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: C.leads }} />
          <span className="text-gray-600">Leads</span>
          <b className="font-extrabold text-gray-900 tabular-nums">{totales.leads}</b>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: C.revisiones }} />
          <span className="text-gray-600">Revisiones agendadas</span>
          <b className="font-extrabold text-gray-900 tabular-nums">{totales.revisiones}</b>
        </span>
      </div>

      {ancho > 0 && (
        <div className="relative">
          <svg
            width={ancho}
            height={ALTO}
            className="block touch-pan-y select-none"
            role="img"
            aria-label={`Por ${porSemana ? "semana" : "día"}: inversión ${formatoCOP(totales.inversion)}, ${totales.leads} leads y ${totales.revisiones} revisiones agendadas en el periodo`}
            onPointerMove={(e) => setFoco(indiceDesde(e.clientX, e.currentTarget))}
            onPointerDown={(e) => setFoco(indiceDesde(e.clientX, e.currentTarget))}
            onPointerLeave={(e) => e.pointerType === "mouse" && setFoco(null)}
          >
            {/* Líneas guía: plata a la izquierda, cantidades a la derecha */}
            {escPlata.pasos.map((k) => (
              <g key={`p${k}`}>
                <line x1={M.izq} x2={ancho - M.der} y1={yPlata(escPlata.tope * k)} y2={yPlata(escPlata.tope * k)} stroke={k === 0 ? "#cdd4df" : "#eef1f6"} />
                <text x={M.izq - 6} y={yPlata(escPlata.tope * k)} dy="0.32em" textAnchor="end" className="fill-gray-500 text-[10px] tabular-nums">
                  {compacto(escPlata.tope * k, true)}
                </text>
              </g>
            ))}
            {escConteo.pasos.map((k) => (
              <text key={`c${k}`} x={ancho - M.der + 6} y={yConteo(escConteo.tope * k)} dy="0.32em" className="fill-gray-500 text-[10px] tabular-nums">
                {Math.round(escConteo.tope * k)}
              </text>
            ))}

            {foco !== null && <rect x={M.izq + paso * foco} y={M.arriba} width={paso} height={altoPlot} fill="#1f6fd1" opacity={0.06} />}

            {/* Inversión: barras */}
            {puntos.map((p, i) => {
              if (!p.inversion) return null;
              const h = Math.max(2, base - yPlata(p.inversion));
              const r = Math.min(4, anchoBarra / 2, h);
              const x = xCentro(i) - anchoBarra / 2;
              const top = base - h;
              const d = `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + anchoBarra - r}Q${x + anchoBarra},${top} ${x + anchoBarra},${top + r}V${base}Z`;
              return <path key={i} d={d} fill={C.inversion} opacity={foco === null || foco === i ? 1 : 0.6} />;
            })}

            {foco !== null && <line x1={xCentro(foco)} x2={xCentro(foco)} y1={M.arriba} y2={base} stroke="#344054" strokeDasharray="2 3" />}

            {/* Leads: línea */}
            <path d={camino} fill="none" stroke={C.leads} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
            {foco !== null && <circle cx={xCentro(foco)} cy={yConteo(puntos[foco].leads)} r={4.5} fill={C.leads} stroke="#fff" strokeWidth={2} />}

            {/* Revisiones agendadas: puntos */}
            {puntos.map((p, i) =>
              p.revisiones ? (
                <circle key={i} cx={xCentro(i)} cy={yConteo(p.revisiones)} r={foco === i ? radioPunto + 1.5 : radioPunto} fill={C.revisiones} stroke="#fff" strokeWidth={1.5} />
              ) : null,
            )}

            {/* Eje X */}
            {puntos.map((p, i) =>
              i % cadaK === 0 ? (
                <text key={p.fecha} x={xCentro(i)} y={ALTO - 6} textAnchor="middle" className="fill-gray-500 text-[10px]">
                  {fmtDia(p.fecha, { day: "numeric", month: "short" })}
                </text>
              ) : null,
            )}
          </svg>

          {/* Recuadro del día tocado */}
          {actual && foco !== null && (
            <div
              className="pointer-events-none absolute top-1 z-10 w-max max-w-[190px] rounded-xl bg-tinta px-3 py-2 text-xs text-white shadow-lg"
              style={xCentro(foco) > ancho / 2 ? { right: ancho - xCentro(foco) + 10 } : { left: xCentro(foco) + 10 }}
              aria-live="polite"
            >
              <p className="mb-1 font-bold first-letter:uppercase">{etiquetaPunto(actual)}</p>
              <p className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-[2px]" style={{ background: C.inversion }} />Inversión: <b className="tabular-nums">{formatoCOP(actual.inversion)}</b></p>
              <p className="flex items-center gap-1.5"><span className="h-0.5 w-2.5 rounded-full" style={{ background: C.leads }} />Leads: <b className="tabular-nums">{actual.leads}</b></p>
              <p className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: C.revisiones }} />Revisiones: <b className="tabular-nums">{actual.revisiones}</b></p>
            </div>
          )}
        </div>
      )}

      <p className="mt-1 text-xs text-gray-500">
        Plata a la izquierda; leads y revisiones a la derecha. Toca o pasa el mouse para ver cada {porSemana ? "semana" : "día"}.
      </p>

      <details className="mt-3 rounded-xl border border-gray-200">
        <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold text-gray-700">Ver la tabla por {porSemana ? "semana" : "día"}</summary>
        <div className="max-h-80 overflow-auto border-t border-gray-100">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-3 py-2">{porSemana ? "Semana" : "Día"}</th>
                <th className="px-3 py-2 text-right">Inversión</th>
                <th className="px-3 py-2 text-right">Leads</th>
                <th className="px-3 py-2 text-right">Revisiones</th>
                <th className="px-3 py-2 text-right">Ventas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {[...puntos].reverse().map((p) => (
                <tr key={p.fecha}>
                  <td className="px-3 py-1.5 text-gray-700">{fmtDia(p.fecha, { day: "numeric", month: "short" })}</td>
                  <td className="px-3 py-1.5 text-right">{formatoCOP(p.inversion)}</td>
                  <td className="px-3 py-1.5 text-right">{p.leads}</td>
                  <td className="px-3 py-1.5 text-right">{p.revisiones}</td>
                  <td className="px-3 py-1.5 text-right">{p.ventas}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
