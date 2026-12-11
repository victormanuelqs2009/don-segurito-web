import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatoCOP, formatoPorcentaje, hoyBogota, nombreMes, PLATAFORMAS, rangoMes, sumarMeses } from "@/lib/formato";
import type { Campana, Plataforma } from "@/lib/tipos";
import { MensajeError, Tarjeta } from "@/components/ui";
import { Gastos, type Gasto } from "./gastos";
import { MetaAds, type UltimaSync } from "./meta-ads";
import { metaConfigurado } from "@/lib/meta";

export const metadata: Metadata = { title: "Finanzas" };

type Resumen = {
  ingresos: number;
  costo_repuestos: number;
  comisiones: number;
  utilidad_ordenes: number;
  pauta: number;
  otros_gastos: number;
  utilidad_neta: number;
  ordenes_cobradas: number;
  leads: number;
};

type FilaCampana = {
  campana_id: string | null;
  nombre: string;
  plataforma: Plataforma | null;
  activa: boolean | null;
  leads: number;
  cobradas: number;
  ingresos: number;
  utilidad_ordenes: number;
  pauta: number;
};

const VACIO: Resumen = {
  ingresos: 0,
  costo_repuestos: 0,
  comisiones: 0,
  utilidad_ordenes: 0,
  pauta: 0,
  otros_gastos: 0,
  utilidad_neta: 0,
  ordenes_cobradas: 0,
  leads: 0,
};

function dividir(a: number, b: number): number | null {
  return a && b ? a / b : null;
}

function copOGuion(v: number | null) {
  return v === null ? "—" : formatoCOP(Math.round(v));
}

function roas(ingresos: number, pauta: number) {
  if (!pauta) return "—";
  return `${(ingresos / pauta).toFixed(1).replace(".", ",")}x`;
}

export default async function FinanzasPage({ searchParams }: PageProps<"/finanzas">) {
  await requireAdmin();
  const sp = await searchParams;
  const hoy = hoyBogota();
  const mesActual = hoy.slice(0, 7);
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : mesActual;
  const { desde, hasta } = rangoMes(mes);
  const supabase = await createClient();

  const [resumenR, campanasR, gastosR, activasR, syncR] = await Promise.all([
    supabase.rpc("resumen_financiero", { p_desde: desde, p_hasta: hasta }).single<Resumen>(),
    supabase.rpc("finanzas_por_campana", { p_desde: desde, p_hasta: hasta }),
    supabase
      .from("gastos")
      .select("id, fecha, categoria, valor, nota, origen, campanas(nombre)")
      .gte("fecha", desde)
      .lte("fecha", hasta)
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<Gasto[]>(),
    supabase.from("campanas").select("id, nombre, plataforma, mensaje_whatsapp, activa").order("activa", { ascending: false }).order("nombre").returns<Campana[]>(),
    supabase
      .from("sincronizaciones_meta")
      .select("created_at, origen, ok, filas, mensaje")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<NonNullable<UltimaSync>>(),
  ]);

  const error = resumenR.error ?? campanasR.error ?? gastosR.error;
  const r = resumenR.data ?? VACIO;
  const filas = ((campanasR.data ?? []) as FilaCampana[]).filter((f) => f.leads || f.cobradas || f.pauta);
  const tasaCierre = formatoPorcentaje(r.ordenes_cobradas, r.leads);
  const fechaSugerida = mes === mesActual ? hoy : desde;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Finanzas</h1>
        <Link href="/comisiones" className="text-sm font-semibold text-marca">
          Liquidar comisiones →
        </Link>
      </div>

      <nav className="flex items-center justify-between rounded-2xl bg-white p-2 shadow-sm" aria-label="Cambiar mes">
        <Link href={`/finanzas?mes=${sumarMeses(mes, -1)}`} className="rounded-xl px-4 py-2 text-lg font-bold text-gray-600 active:bg-gray-100" aria-label="Mes anterior">
          ‹
        </Link>
        <div className="text-center">
          <p className="font-semibold text-gray-900">{nombreMes(mes)}</p>
          {mes !== mesActual && (
            <Link href="/finanzas" className="text-xs text-marca">
              Ir al mes actual
            </Link>
          )}
        </div>
        <Link href={`/finanzas?mes=${sumarMeses(mes, 1)}`} className="rounded-xl px-4 py-2 text-lg font-bold text-gray-600 active:bg-gray-100" aria-label="Mes siguiente">
          ›
        </Link>
      </nav>

      <MensajeError error={error ? "No se pudieron cargar las finanzas. Revisa que la migración de la Fase 4 esté aplicada." : null} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador titulo="Ingresos" valor={formatoCOP(r.ingresos)} detalle={`${r.ordenes_cobradas} órdenes cobradas`} />
        <Indicador
          titulo="Utilidad neta"
          valor={formatoCOP(r.utilidad_neta)}
          detalle={r.ingresos ? `${formatoPorcentaje(r.utilidad_neta, r.ingresos)} de los ingresos` : "Sin ingresos"}
          tono={r.utilidad_neta < 0 ? "malo" : "bueno"}
        />
        <Indicador titulo="Pauta" valor={formatoCOP(r.pauta)} detalle={`ROAS ${roas(r.ingresos, r.pauta)}`} />
        <Indicador titulo="Leads" valor={String(r.leads)} detalle={`Cierre ${tasaCierre}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="De dónde sale la utilidad">
          <dl className="space-y-2 text-sm">
            <Linea texto="Ingresos cobrados" valor={r.ingresos} />
            <Linea texto="Costo de repuestos" valor={-r.costo_repuestos} />
            <Linea texto="Comisiones de técnicos" valor={-r.comisiones} />
            <Linea texto="Utilidad de las órdenes" valor={r.utilidad_ordenes} fuerte />
            <Linea texto="Pauta (publicidad)" valor={-r.pauta} />
            <Linea texto="Otros gastos" valor={-r.otros_gastos} />
            <Linea texto="Utilidad neta" valor={r.utilidad_neta} fuerte />
          </dl>
          <p className="mt-3 text-xs text-gray-500">
            Cuenta las órdenes cobradas en el mes (fecha de cobro) y los gastos con fecha del mes. Los leads son las órdenes creadas en el mes.
          </p>
        </Tarjeta>

        <div className="space-y-4">
        <Tarjeta titulo="Meta Ads">
          <MetaAds configurado={metaConfigurado()} ultima={syncR.data ?? null} />
        </Tarjeta>
        <Tarjeta titulo="Gastos del mes">
          <Gastos gastos={gastosR.data ?? []} campanas={(activasR.data ?? []).filter((c) => c.activa)} fechaSugerida={fechaSugerida} />
        </Tarjeta>
        </div>
      </div>

      <Tarjeta titulo="Resultados por campaña">
        {filas.length ? (
          <>
            {/* Celular: tarjetas */}
            <ul className="space-y-3 lg:hidden">
              {filas.map((f) => (
                <li key={f.campana_id ?? "sin"} className="rounded-xl border border-gray-100 p-3">
                  <div className="mb-2 flex items-baseline justify-between gap-2">
                    <p className="font-semibold text-gray-900">{f.nombre}</p>
                    <p className="text-xs text-gray-500">{f.plataforma ? PLATAFORMAS[f.plataforma] : ""}</p>
                  </div>
                  <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-sm">
                    <Dato t="Leads" v={String(f.leads)} />
                    <Dato t="Cobradas" v={String(f.cobradas)} />
                    <Dato t="Cierre" v={formatoPorcentaje(f.cobradas, f.leads)} />
                    <Dato t="Pauta" v={formatoCOP(f.pauta)} />
                    <Dato t="Costo/lead" v={copOGuion(dividir(f.pauta, f.leads))} />
                    <Dato t="Costo/cliente" v={copOGuion(dividir(f.pauta, f.cobradas))} />
                    <Dato t="Ingresos" v={formatoCOP(f.ingresos)} />
                    <Dato t="Utilidad" v={formatoCOP(f.utilidad_ordenes - f.pauta)} />
                    <Dato t="ROAS" v={roas(f.ingresos, f.pauta)} fuerte />
                  </dl>
                </li>
              ))}
            </ul>

            {/* Computador: tabla */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                    <th className="py-2 pr-3">Campaña</th>
                    <th className="px-3 py-2 text-right">Leads</th>
                    <th className="px-3 py-2 text-right">Cobradas</th>
                    <th className="px-3 py-2 text-right">Cierre</th>
                    <th className="px-3 py-2 text-right">Pauta</th>
                    <th className="px-3 py-2 text-right">Costo por lead</th>
                    <th className="px-3 py-2 text-right">Costo por cliente</th>
                    <th className="px-3 py-2 text-right">Ingresos</th>
                    <th className="px-3 py-2 text-right" title="Utilidad de las órdenes menos la pauta">
                      Utilidad
                    </th>
                    <th className="py-2 pl-3 text-right">ROAS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filas.map((f) => (
                    <tr key={f.campana_id ?? "sin"}>
                      <td className="py-2 pr-3">
                        <p className="font-medium text-gray-900">{f.nombre}</p>
                        <p className="text-xs text-gray-500">
                          {f.plataforma ? PLATAFORMAS[f.plataforma] : "Órdenes sin campaña"}
                          {f.activa === false ? " · inactiva" : ""}
                        </p>
                      </td>
                      <td className="px-3 py-2 text-right">{f.leads}</td>
                      <td className="px-3 py-2 text-right">{f.cobradas}</td>
                      <td className="px-3 py-2 text-right">{formatoPorcentaje(f.cobradas, f.leads)}</td>
                      <td className="px-3 py-2 text-right">{formatoCOP(f.pauta)}</td>
                      <td className="px-3 py-2 text-right">{copOGuion(dividir(f.pauta, f.leads))}</td>
                      <td className="px-3 py-2 text-right">{copOGuion(dividir(f.pauta, f.cobradas))}</td>
                      <td className="px-3 py-2 text-right">{formatoCOP(f.ingresos)}</td>
                      <td className={`px-3 py-2 text-right ${f.utilidad_ordenes - f.pauta < 0 ? "text-red-600" : ""}`}>
                        {formatoCOP(f.utilidad_ordenes - f.pauta)}
                      </td>
                      <td className="py-2 pl-3 text-right font-semibold">{roas(f.ingresos, f.pauta)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-gray-500">
              ROAS = ingresos ÷ pauta (3,0x quiere decir que cada $1 de publicidad trajo $3 cobrados). Costo por cliente = pauta ÷ órdenes cobradas.
            </p>
          </>
        ) : (
          <p className="text-sm text-gray-500">No hay leads, cobros ni pauta este mes.</p>
        )}
      </Tarjeta>
    </div>
  );
}

function Indicador({ titulo, valor, detalle, tono }: { titulo: string; valor: string; detalle: string; tono?: "bueno" | "malo" }) {
  const color = tono === "malo" ? "text-red-600" : tono === "bueno" ? "text-emerald-700" : "text-gray-900";
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{titulo}</p>
      <p className={`mt-1 text-xl font-bold ${color}`}>{valor}</p>
      <p className="mt-0.5 text-xs text-gray-500">{detalle}</p>
    </div>
  );
}

function Linea({ texto, valor, fuerte }: { texto: string; valor: number; fuerte?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${fuerte ? "border-t border-gray-200 pt-2 font-semibold text-gray-900" : "text-gray-700"}`}>
      <dt>{texto}</dt>
      <dd className={valor < 0 ? "text-red-600" : ""}>{valor < 0 ? `− ${formatoCOP(-valor)}` : formatoCOP(valor)}</dd>
    </div>
  );
}

function Dato({ t, v, fuerte }: { t: string; v: string; fuerte?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{t}</dt>
      <dd className={fuerte ? "font-bold text-gray-900" : "text-gray-900"}>{v}</dd>
    </div>
  );
}
