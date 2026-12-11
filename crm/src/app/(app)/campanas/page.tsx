import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatoCOP, formatoFechaHora, inicioDiaIso, sumarDias } from "@/lib/formato";
import { metaConfigurado } from "@/lib/meta";
import { PERIODOS, etiquetaRango, leerPeriodo, type Periodo } from "@/lib/periodo";
import { Icono } from "@/components/icono";
import { MensajeError, Tarjeta } from "@/components/ui";
import { GraficasDiarias, type Dia } from "./graficas";
import { MetaAds, type UltimaSync } from "./meta-ads";
import { Resultados, type FilaCampana, type FilaMeta, type Lead, type Venta } from "./resultados";

export const metadata: Metadata = { title: "Campañas" };

type FilaDia = {
  fecha: string;
  inversion: number;
  impresiones: number;
  clics: number;
  conversaciones: number;
  leads: number;
  revisiones: number;
  ventas: number;
  ingresos: number;
};

type Totales = Omit<FilaDia, "fecha">;

function sumar(filas: FilaDia[]): Totales {
  const t: Totales = { inversion: 0, impresiones: 0, clics: 0, conversaciones: 0, leads: 0, revisiones: 0, ventas: 0, ingresos: 0 };
  for (const f of filas) for (const k of Object.keys(t) as (keyof Totales)[]) t[k] += Number(f[k] ?? 0);
  return t;
}

const div = (a: number, b: number) => (b ? a / b : null);

export default async function CampanasPage({ searchParams }: PageProps<"/campanas">) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: primerDia } = await supabase.rpc("campanas_primer_dia");
  const per = leerPeriodo(sp, (primerDia as string | null) ?? null);
  const { desde, hasta } = per;
  const inicio = inicioDiaIso(desde);
  const fin = inicioDiaIso(sumarDias(hasta, 1));
  const porNivel = (nivel: "campaign" | "adset" | "ad") =>
    supabase.rpc("meta_por_nivel", { p_desde: desde, p_hasta: hasta, p_nivel: nivel }).then((x) => (x.data ?? []) as FilaMeta[]);

  const [diarioR, anteriorR, syncR, campanasR, metaCampana, metaConjunto, metaAnuncio, ventasR, leadsR] = await Promise.all([
    supabase.rpc("campanas_diario", { p_desde: desde, p_hasta: hasta }),
    per.anterior
      ? supabase.rpc("campanas_diario", { p_desde: per.anterior.desde, p_hasta: per.anterior.hasta })
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from("sincronizaciones_meta")
      .select("created_at, origen, ok, filas, mensaje")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<NonNullable<UltimaSync>>(),
    supabase.rpc("finanzas_por_campana", { p_desde: desde, p_hasta: hasta }),
    porNivel("campaign"),
    porNivel("adset"),
    porNivel("ad"),
    supabase
      .from("ordenes")
      .select("id, numero, fecha_cobro, total_cobrado, clientes(nombre), campanas(nombre), tecnicos(nombre)")
      .eq("etapa", "cobrado")
      .gte("fecha_cobro", inicio)
      .lt("fecha_cobro", fin)
      .order("fecha_cobro", { ascending: false })
      .returns<Venta[]>(),
    supabase
      .from("ordenes")
      .select("id, numero, created_at, etapa, clientes(nombre), campanas(nombre)")
      .gte("created_at", inicio)
      .lt("created_at", fin)
      .order("created_at", { ascending: false })
      .returns<Lead[]>(),
  ]);

  const filas = ((diarioR.data ?? []) as FilaDia[]).map((f) => ({ ...f, fecha: String(f.fecha).slice(0, 10) }));
  const t = sumar(filas);
  const a = anteriorR.data ? sumar(anteriorR.data as FilaDia[]) : null;
  const conectado = metaConfigurado();
  const dias: Dia[] = filas.map((f) => ({
    fecha: f.fecha,
    inversion: Number(f.inversion),
    leads: f.leads,
    revisiones: f.revisiones,
    ventas: f.ventas,
  }));

  const kpis: Kpi[] = [
    { titulo: "Inversión", valor: formatoCOP(t.inversion), actual: t.inversion, antes: a?.inversion, sentido: "neutro", detalle: `${t.impresiones.toLocaleString("es-CO")} impresiones` },
    { titulo: "Leads", valor: String(t.leads), actual: t.leads, antes: a?.leads, sentido: "subir", detalle: "Desde Meta" },
    {
      titulo: "Costo por lead",
      valor: div(t.inversion, t.leads) === null ? "—" : formatoCOP(div(t.inversion, t.leads)),
      actual: div(t.inversion, t.leads),
      antes: a ? div(a.inversion, a.leads) : undefined,
      sentido: "bajar",
      detalle: "Inversión ÷ leads",
    },
    {
      titulo: "ROAS",
      valor: div(t.ingresos, t.inversion) === null ? "—" : `${div(t.ingresos, t.inversion)!.toFixed(1).replace(".", ",")}x`,
      actual: div(t.ingresos, t.inversion),
      antes: a ? div(a.ingresos, a.inversion) : undefined,
      sentido: "subir",
      detalle: `${formatoCOP(t.ingresos)} cobrados`,
      destacado: true,
    },
  ];
  const secundarios: Kpi[] = [
    { titulo: "Conversaciones", valor: t.conversaciones.toLocaleString("es-CO"), actual: t.conversaciones, antes: a?.conversaciones, sentido: "subir" },
    {
      titulo: "Costo por conversación",
      valor: div(t.inversion, t.conversaciones) === null ? "—" : formatoCOP(div(t.inversion, t.conversaciones)),
      actual: div(t.inversion, t.conversaciones),
      antes: a ? div(a.inversion, a.conversaciones) : undefined,
      sentido: "bajar",
    },
    {
      titulo: "CTR",
      valor: div(t.clics, t.impresiones) === null ? "—" : `${((t.clics / t.impresiones) * 100).toFixed(2).replace(".", ",")}%`,
      actual: div(t.clics, t.impresiones),
      antes: a ? div(a.clics, a.impresiones) : undefined,
      sentido: "subir",
    },
    { titulo: "Revisiones agendadas", valor: String(t.revisiones), actual: t.revisiones, antes: a?.revisiones, sentido: "subir" },
    { titulo: "Ventas", valor: String(t.ventas), actual: t.ventas, antes: a?.ventas, sentido: "subir" },
    {
      titulo: "Cierre",
      valor: div(t.ventas, t.leads) === null ? "—" : `${Math.round((t.ventas / t.leads) * 100)}%`,
      actual: div(t.ventas, t.leads),
      antes: a ? div(a.ventas, a.leads) : undefined,
      sentido: "subir",
    },
  ];

  const ultima = syncR.data ?? null;

  return (
    <div className="space-y-5">
      {/* Encabezado azul noche con el selector de periodo */}
      <section className="-mx-4 -mt-5 bg-tinta px-4 pt-5 pb-16 text-white md:-mx-8 md:-mt-8 md:px-8 md:pt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold tracking-wider text-white/60 uppercase">Comercial · Meta Ads</p>
            <h1 className="text-2xl font-extrabold md:text-[28px]">Campañas</h1>
            <p className="text-sm text-white/70">
              {etiquetaRango(desde, hasta)}
              {ultima?.ok && ` · Actualizado ${formatoFechaHora(ultima.created_at)}`}
            </p>
          </div>
        </div>
        <SelectorPeriodo per={per} />
      </section>

      <div className="relative -mt-14 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <TarjetaKpi key={k.titulo} k={k} comparar={Boolean(a)} />
        ))}
      </div>

      <div className="tarjeta grid grid-cols-2 divide-gray-100 overflow-hidden sm:grid-cols-3 lg:grid-cols-6 lg:divide-x">
        {secundarios.map((k) => (
          <div key={k.titulo} className="border-b border-gray-100 p-3.5 lg:border-b-0">
            <p className="text-[11px] font-bold tracking-wider text-gray-500 uppercase">{k.titulo}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-lg font-extrabold text-gray-900 tabular-nums">{k.valor}</span>
              {a ? <Variacion k={k} /> : null}
            </div>
          </div>
        ))}
      </div>

      <MensajeError error={diarioR.error ? "No se pudieron cargar los datos por día. Falta aplicar la migración de Campañas en Supabase." : null} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Tarjeta titulo="Tendencia diaria">
          {!conectado && t.inversion === 0 && (
            <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Meta Ads no está conectado, por eso la inversión sale en cero. Leads y revisiones sí vienen de la app.
            </p>
          )}
          <GraficasDiarias dias={dias} />
        </Tarjeta>

        <div className="space-y-5">
          <Tarjeta titulo="Embudo · del anuncio a la venta">
            <Embudo t={t} />
          </Tarjeta>
          <Tarjeta titulo="Sincronización con Meta">
            <MetaAds configurado={conectado} ultima={ultima} />
          </Tarjeta>
        </div>
      </div>

      <Resultados
        mes={`${desde}_${hasta}`}
        campanas={(campanasR.data ?? []) as FilaCampana[]}
        meta={{ campaign: metaCampana, adset: metaConjunto, ad: metaAnuncio }}
        ventas={ventasR.data ?? []}
        leads={leadsR.data ?? []}
        metaConectado={conectado}
      />

      <p className="text-xs text-gray-500">
        Inversión, impresiones, clics y conversaciones vienen de Meta. Leads, revisiones y ventas son órdenes de la app con una campaña de Meta
        (las órdenes sin campaña no cuentan aquí). Las revisiones se cuentan el día de la cita. La comparación es contra el periodo anterior del mismo
        largo.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------

type Kpi = {
  titulo: string;
  valor: string;
  actual: number | null;
  antes?: number | null;
  /** Hacia dónde es bueno que vaya: subir, bajar o neutro (la inversión). */
  sentido: "subir" | "bajar" | "neutro";
  detalle?: string;
  destacado?: boolean;
};

function Variacion({ k, sobreOscuro }: { k: Kpi; sobreOscuro?: boolean }) {
  if (k.actual === null || k.antes === undefined || k.antes === null || k.antes === 0) {
    return <span className={`text-[11px] font-medium ${sobreOscuro ? "text-white/60" : "text-gray-400"}`}>sin comparación</span>;
  }
  const cambio = (k.actual - k.antes) / k.antes;
  const pct = Math.round(cambio * 100);
  const sube = cambio > 0;
  const bueno = k.sentido === "neutro" || pct === 0 ? null : (k.sentido === "subir") === sube;
  const tono =
    bueno === null
      ? sobreOscuro
        ? "bg-white/15 text-white"
        : "bg-gray-100 text-gray-700"
      : bueno
        ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
        : "bg-rose-50 text-rose-800 ring-1 ring-rose-200";
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${tono}`} title="Comparado con el periodo anterior">
      <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {sube ? <path d="M2 8.5 5 5.5l2 2L10 4.5M7.5 4.5H10V7" /> : <path d="M2 3.5 5 6.5l2-2 3 3M7.5 7.5H10V5" />}
      </svg>
      <span className="sr-only">{sube ? "subió" : "bajó"}</span>
      {sube ? "+" : ""}
      {pct}%
    </span>
  );
}

function TarjetaKpi({ k, comparar }: { k: Kpi; comparar: boolean }) {
  return (
    <div className={`rounded-2xl p-4 shadow-md ${k.destacado ? "bg-tinta-suave text-white ring-1 ring-white/10" : "bg-white"}`}>
      <div className="flex flex-wrap items-start justify-between gap-1.5">
        <p className={`text-[11px] font-bold tracking-wider uppercase ${k.destacado ? "text-white/70" : "text-gray-500"}`}>{k.titulo}</p>
        {comparar && <Variacion k={k} sobreOscuro={k.destacado} />}
      </div>
      <p className={`mt-1.5 text-2xl leading-tight font-extrabold tabular-nums md:text-[28px] ${k.destacado ? "text-white" : "text-gray-900"}`}>{k.valor}</p>
      {k.detalle && <p className={`mt-0.5 truncate text-xs ${k.destacado ? "text-white/70" : "text-gray-500"}`}>{k.detalle}</p>}
    </div>
  );
}

function SelectorPeriodo({ per }: { per: Periodo }) {
  return (
    <div className="mt-4 space-y-2">
      <nav aria-label="Periodo" className="sin-barra -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
        {PERIODOS.filter((p) => p.clave !== "rango").map((p) => {
          const on = per.clave === p.clave;
          return (
            <Link
              key={p.clave}
              href={`/campanas?p=${p.clave}`}
              aria-current={on ? "page" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-sm font-semibold ${on ? "bg-white text-tinta shadow" : "bg-white/10 text-white/85 hover:bg-white/20"}`}
            >
              {p.nombre}
            </Link>
          );
        })}
      </nav>
      <details className="group" open={per.clave === "rango"}>
        <summary className="sin-flecha inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-white/85 hover:text-white">
          <Icono nombre="calendario" className="h-4 w-4" />
          {per.clave === "rango" ? "Fechas elegidas" : "Elegir fechas"}
        </summary>
        <form action="/campanas" className="mt-2 flex flex-wrap items-end gap-2">
          <input type="hidden" name="p" value="rango" />
          <label className="text-xs font-semibold text-white/70">
            Desde
            <input type="date" name="desde" defaultValue={per.desde} required className="mt-1 block min-h-10 rounded-xl border-0 bg-white px-3 text-sm text-gray-900" />
          </label>
          <label className="text-xs font-semibold text-white/70">
            Hasta
            <input type="date" name="hasta" defaultValue={per.hasta} required className="mt-1 block min-h-10 rounded-xl border-0 bg-white px-3 text-sm text-gray-900" />
          </label>
          <button className="min-h-10 rounded-xl bg-acento px-4 text-sm font-bold text-white hover:bg-acento-oscuro">Ver</button>
        </form>
      </details>
    </div>
  );
}

function Embudo({ t }: { t: Totales }) {
  const pasos = [
    { nombre: "Impresiones", valor: t.impresiones },
    { nombre: "Clics", valor: t.clics },
    { nombre: "Conversaciones", valor: t.conversaciones },
    { nombre: "Leads", valor: t.leads },
    { nombre: "Revisiones agendadas", valor: t.revisiones },
    { nombre: "Ventas", valor: t.ventas },
  ];
  // Escala logarítmica: las etapas van de miles a unidades
  const max = Math.log10(Math.max(10, ...pasos.map((p) => p.valor)) + 1);
  const ancho = (v: number) => (v > 0 ? Math.max(3, (Math.log10(v + 1) / max) * 100) : 0);
  return (
    <div>
      <ol className="space-y-2.5">
        {pasos.map((p, i) => {
          const anterior = i ? pasos[i - 1].valor : 0;
          return (
            <li key={p.nombre}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold text-gray-700">{p.nombre}</span>
                <span className="font-extrabold text-gray-900 tabular-nums">{p.valor.toLocaleString("es-CO")}</span>
              </div>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${ancho(p.valor)}%`, background: i === pasos.length - 1 ? "#ef7a1a" : i >= 3 ? "#1657a8" : "#8fb5e8" }}
                />
              </div>
              {i > 0 && (
                <p className="mt-0.5 text-right text-[11px] text-gray-500">
                  {anterior ? `${((p.valor / anterior) * 100).toFixed(1).replace(".", ",")}% del paso anterior` : "—"}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-[11px] text-gray-500">Barras en escala logarítmica para comparar etapas muy distintas.</p>
    </div>
  );
}
