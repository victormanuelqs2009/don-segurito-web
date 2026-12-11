import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatoCOP, formatoPorcentaje, hoyBogota, nombreMes, rangoMes, sumarMeses } from "@/lib/formato";
import type { Campana } from "@/lib/tipos";
import { MensajeError, Tarjeta } from "@/components/ui";
import { Gastos, type Gasto } from "./gastos";
import { Icono } from "@/components/icono";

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

  const [resumenR, gastosR, activasR] = await Promise.all([
    supabase.rpc("resumen_financiero", { p_desde: desde, p_hasta: hasta }).single<Resumen>(),
    supabase
      .from("gastos")
      .select("id, fecha, categoria, valor, nota, origen, campanas(nombre)")
      .gte("fecha", desde)
      .lte("fecha", hasta)
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<Gasto[]>(),
    supabase.from("campanas").select("id, nombre, plataforma, mensaje_whatsapp, activa").order("activa", { ascending: false }).order("nombre").returns<Campana[]>(),
  ]);

  const error = resumenR.error ?? gastosR.error;
  const r = resumenR.data ?? VACIO;
  const fechaSugerida = mes === mesActual ? hoy : desde;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-gray-900 md:text-[28px]">Finanzas</h1>
        <Link href="/comisiones" className="inline-flex min-h-10 items-center gap-1 rounded-lg text-sm font-semibold text-marca">
          Liquidar comisiones
          <Icono nombre="derecha" className="h-4 w-4" />
        </Link>
      </div>

      <nav className="flex items-center justify-between tarjeta p-2 " aria-label="Cambiar mes">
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
        <Indicador titulo="Otros gastos" valor={formatoCOP(r.otros_gastos)} detalle="Transporte, herramientas y otros" />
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
            Cuenta las órdenes cobradas en el mes (fecha de cobro) y los gastos con fecha del mes.
          </p>
        </Tarjeta>

        <div className="space-y-4">
        <Link href="/campanas" className="tarjeta pulsable flex items-center gap-3 p-4 hover:shadow-md">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-marca-claro text-marca">
            <Icono nombre="campanas" className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-gray-900">Campañas de Meta</span>
            <span className="block text-sm text-gray-500">Leads, inversión por día, embudo y resultados por anuncio</span>
          </span>
          <Icono nombre="derecha" className="h-5 w-5 text-gray-400" />
        </Link>
        <Tarjeta titulo="Gastos del mes">
          <Gastos gastos={gastosR.data ?? []} campanas={(activasR.data ?? []).filter((c) => c.activa)} fechaSugerida={fechaSugerida} />
        </Tarjeta>
        </div>
      </div>

    </div>
  );
}

function Indicador({ titulo, valor, detalle, tono }: { titulo: string; valor: string; detalle: string; tono?: "bueno" | "malo" }) {
  const color = tono === "malo" ? "text-red-600" : tono === "bueno" ? "text-emerald-700" : "text-gray-900";
  return (
    <div className="tarjeta p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{titulo}</p>
      <p className={`mt-1 text-xl font-extrabold tabular-nums ${color}`}>{valor}</p>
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
