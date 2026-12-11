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

type Serie = {
  clave: "inversion" | "leads" | "revisiones";
  titulo: string;
  forma: "barras" | "linea";
  color: string;
  dinero?: boolean;
};

// Un color por medida (validado: separación para daltonismo y contraste con texto aparte).
const SERIES: Serie[] = [
  { clave: "inversion", titulo: "Inversión por día", forma: "barras", color: "#1f6fd1", dinero: true },
  { clave: "leads", titulo: "Leads por día", forma: "linea", color: "#ef7a1a" },
  { clave: "revisiones", titulo: "Revisiones agendadas por día", forma: "barras", color: "#0f9d7a" },
];

const ALTO = 132;
const M = { arriba: 8, abajo: 22, izq: 44, der: 8 };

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

  return (
    <div ref={caja} className="relative">
      {/* Lectura del punto tocado (una sola para las tres gráficas) */}
      <div className="sticky top-14 z-10 -mx-1 mb-2 min-h-12 rounded-xl bg-white/95 px-1 py-1 backdrop-blur md:top-0" aria-live="polite">
        {actual ? (
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-sm">
            <span className="w-full text-xs font-semibold text-gray-500 first-letter:uppercase">{etiquetaPunto(actual)}</span>
            {SERIES.map((s) => (
              <span key={s.clave} className="flex items-center gap-1.5">
                <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
                <b className="font-extrabold text-gray-900 tabular-nums">{s.dinero ? formatoCOP(actual[s.clave]) : actual[s.clave]}</b>
                <span className="text-gray-500">{s.clave === "inversion" ? "invertido" : s.clave}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className="pt-1 text-sm text-gray-500">
            Toca o pasa el mouse sobre las gráficas para ver cada {porSemana ? "semana" : "día"}.
          </p>
        )}
      </div>

      {ancho > 0 &&
        SERIES.map((s) => {
          const valores = puntos.map((p) => p[s.clave]);
          const total = valores.reduce((t, v) => t + v, 0);
          const { tope, pasos } = escala(Math.max(...valores, 0), s.dinero);
          const y = (v: number) => M.arriba + (ALTO - M.arriba - M.abajo) * (1 - v / tope);
          const base = y(0);
          const anchoBarra = Math.max(1, Math.min(28, paso - 2));
          const camino = valores.map((v, i) => `${i ? "L" : "M"}${xCentro(i).toFixed(1)},${y(v).toFixed(1)}`).join("");

          return (
            <figure key={s.clave} className="mb-4 last:mb-0">
              <figcaption className="mb-1 flex items-baseline justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-bold text-gray-900">
                  {s.forma === "barras" ? (
                    <span className="h-3 w-3 rounded-[3px]" style={{ background: s.color }} />
                  ) : (
                    <span className="h-0.5 w-3.5 rounded-full" style={{ background: s.color }} />
                  )}
                  {porSemana ? s.titulo.replace("por día", "por semana") : s.titulo}
                </span>
                <span className="text-sm font-extrabold text-gray-900 tabular-nums">
                  {s.dinero ? formatoCOP(total) : total}
                  <span className="ml-1 text-xs font-medium text-gray-500">total</span>
                </span>
              </figcaption>
              <svg
                width={ancho}
                height={ALTO}
                className="block touch-pan-y select-none"
                role="img"
                aria-label={`${s.titulo}: total ${s.dinero ? formatoCOP(total) : total}`}
                onPointerMove={(e) => setFoco(indiceDesde(e.clientX, e.currentTarget))}
                onPointerDown={(e) => setFoco(indiceDesde(e.clientX, e.currentTarget))}
                onPointerLeave={(e) => e.pointerType === "mouse" && setFoco(null)}
              >
                {/* Líneas guía y eje Y */}
                {pasos.map((k) => {
                  const v = tope * k;
                  return (
                    <g key={k}>
                      <line x1={M.izq} x2={ancho - M.der} y1={y(v)} y2={y(v)} stroke={k === 0 ? "#cdd4df" : "#eef1f6"} strokeWidth={1} />
                      <text x={M.izq - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-gray-500 text-[10px] tabular-nums">
                        {compacto(v, s.dinero)}
                      </text>
                    </g>
                  );
                })}

                {/* Marca del punto con foco */}
                {foco !== null && <rect x={M.izq + paso * foco} y={M.arriba} width={paso} height={base - M.arriba} fill="#1f6fd1" opacity={0.06} />}

                {s.forma === "barras"
                  ? valores.map((v, i) => {
                      if (!v) return null;
                      const h = Math.max(2, base - y(v));
                      const r = Math.min(4, anchoBarra / 2, h);
                      const x = xCentro(i) - anchoBarra / 2;
                      const top = base - h;
                      // Barra con las esquinas de arriba redondeadas, pegada a la base
                      const d = `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + anchoBarra - r}Q${x + anchoBarra},${top} ${x + anchoBarra},${top + r}V${base}Z`;
                      return <path key={i} d={d} fill={s.color} opacity={foco === null || foco === i ? 1 : 0.55} />;
                    })
                  : (
                    <>
                      <path d={camino} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                      {n <= 45 &&
                        valores.map((v, i) => (
                          <circle key={i} cx={xCentro(i)} cy={y(v)} r={foco === i ? 4.5 : 2.5} fill={foco === i ? s.color : "#fff"} stroke={s.color} strokeWidth={2} />
                        ))}
                    </>
                  )}

                {foco !== null && <line x1={xCentro(foco)} x2={xCentro(foco)} y1={M.arriba} y2={base} stroke="#344054" strokeWidth={1} strokeDasharray="2 3" />}

                {/* Eje X */}
                {puntos.map((p, i) =>
                  i % cadaK === 0 ? (
                    <text key={p.fecha} x={xCentro(i)} y={ALTO - 6} textAnchor="middle" className="fill-gray-500 text-[10px]">
                      {fmtDia(p.fecha, { day: "numeric", month: "short" })}
                    </text>
                  ) : null,
                )}
              </svg>
            </figure>
          );
        })}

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
