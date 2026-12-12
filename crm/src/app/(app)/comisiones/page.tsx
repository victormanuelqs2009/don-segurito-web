import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { diaBogota, formatoCOP, hoyBogota, inicioDiaIso, sumarDias } from "@/lib/formato";
import { claseBoton, claseInput, Etiqueta, MensajeError, PuntoTecnico, Tarjeta, Volver } from "@/components/ui";
import { CopiarResumen } from "./copiar";

export const metadata: Metadata = { title: "Comisiones" };

type Tecnico = {
  id: string;
  nombre: string;
  color: string;
  activo: boolean;
  tipo_comision: "porcentaje_mano_obra" | "valor_fijo";
  valor_comision: number;
};

type Fila = {
  id: string;
  numero: number;
  fecha_cobro: string;
  valor_mano_obra: number;
  total_cobrado: number;
  comision_tecnico: number | null;
  reparacion_aceptada: boolean;
  clientes: { nombre: string } | null;
};

const esFecha = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

function fechaCorta(dia: string) {
  const [a, m, d] = dia.split("-");
  return `${d}/${m}/${a}`;
}

function reglaComision(t: Tecnico) {
  return t.tipo_comision === "valor_fijo" ? `${formatoCOP(t.valor_comision)} fijos por orden` : `${t.valor_comision}% del valor del servicio`;
}

export default async function ComisionesPage({ searchParams }: PageProps<"/comisiones">) {
  await requireAdmin();
  const sp = await searchParams;
  const hoy = hoyBogota();
  const desde = esFecha(sp.desde) ? sp.desde : `${hoy.slice(0, 7)}-01`;
  const hasta = esFecha(sp.hasta) && sp.hasta >= desde ? sp.hasta : hoy < desde ? desde : hoy;
  const supabase = await createClient();

  const { data: tecnicos, error: errorTecnicos } = await supabase
    .from("tecnicos")
    .select("id, nombre, color, activo, tipo_comision, valor_comision")
    .order("activo", { ascending: false })
    .order("nombre")
    .returns<Tecnico[]>();

  const lista = tecnicos ?? [];
  const tecnico = lista.find((t) => t.id === sp.tecnico) ?? lista.find((t) => t.activo) ?? lista[0];

  const { data: filas, error } = tecnico
    ? await supabase
        .from("ordenes")
        .select("id, numero, fecha_cobro, valor_mano_obra, total_cobrado, comision_tecnico, reparacion_aceptada, clientes(nombre)")
        .eq("tecnico_id", tecnico.id)
        .eq("etapa", "cobrado")
        .gte("fecha_cobro", inicioDiaIso(desde))
        .lt("fecha_cobro", inicioDiaIso(sumarDias(hasta, 1)))
        .order("fecha_cobro")
        .returns<Fila[]>()
    : { data: [] as Fila[], error: null };

  const ordenes = filas ?? [];
  const total = ordenes.reduce((s, o) => s + (o.comision_tecnico ?? 0), 0);
  const totalCobrado = ordenes.reduce((s, o) => s + o.total_cobrado, 0);

  const resumen = tecnico
    ? [
        `*Liquidación de comisiones - Don Segurito*`,
        `Técnico: ${tecnico.nombre}`,
        `Del ${fechaCorta(desde)} al ${fechaCorta(hasta)}`,
        ``,
        ...ordenes.map(
          (o) => `#${o.numero} ${fechaCorta(diaBogota(o.fecha_cobro))} ${o.clientes?.nombre ?? ""}: ${formatoCOP(o.comision_tecnico ?? 0)}`,
        ),
        ``,
        `Órdenes: ${ordenes.length}`,
        `*Total a pagar: ${formatoCOP(total)}*`,
      ].join("\n")
    : "";

  return (
    <div className="space-y-4">
      <Volver href="/finanzas" texto="Finanzas" />
      <h1 className="text-2xl font-extrabold text-gray-900">Liquidar comisiones</h1>

      <Tarjeta>
        <form method="get" className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
          <div>
            <Etiqueta htmlFor="tecnico">Técnico</Etiqueta>
            <select id="tecnico" name="tecnico" defaultValue={tecnico?.id} className={claseInput}>
              {lista.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                  {t.activo ? "" : " (inactivo)"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Etiqueta htmlFor="desde">Desde</Etiqueta>
            <input id="desde" name="desde" type="date" defaultValue={desde} className={claseInput} />
          </div>
          <div>
            <Etiqueta htmlFor="hasta">Hasta</Etiqueta>
            <input id="hasta" name="hasta" type="date" defaultValue={hasta} className={claseInput} />
          </div>
          <button type="submit" className={claseBoton}>
            Ver
          </button>
        </form>
      </Tarjeta>

      <MensajeError error={errorTecnicos || error ? "No se pudieron cargar las comisiones." : null} />

      {!tecnico ? (
        <Tarjeta>
          <p className="text-sm text-gray-500">
            Aún no hay técnicos. Créalos en <Link href="/administracion" className="text-marca underline">Administración</Link>.
          </p>
        </Tarjeta>
      ) : (
        <>
          <div className="tarjeta p-4">
            <div className="flex items-center gap-2">
              <PuntoTecnico color={tecnico.color} />
              <p className="font-semibold text-gray-900">{tecnico.nombre}</p>
            </div>
            <p className="text-xs text-gray-500">Regla actual: {reglaComision(tecnico)}</p>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Total a pagar</p>
            <p className="text-3xl font-bold text-emerald-700">{formatoCOP(total)}</p>
            <p className="text-sm text-gray-600">
              {ordenes.length} {ordenes.length === 1 ? "orden cobrada" : "órdenes cobradas"} · {formatoCOP(totalCobrado)} cobrados a clientes
            </p>
            {ordenes.length > 0 && (
              <div className="mt-3">
                <CopiarResumen texto={resumen} />
              </div>
            )}
          </div>

          <Tarjeta titulo="Detalle">
            {ordenes.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                      <th className="py-2 pr-3">Orden</th>
                      <th className="px-3 py-2 text-right">Valor del servicio</th>
                      <th className="hidden px-3 py-2 text-right sm:table-cell">Cobrado</th>
                      <th className="py-2 pl-3 text-right">Comisión</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {ordenes.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2 pr-3">
                          <Link href={`/ordenes/${o.id}`} className="font-medium text-marca">
                            #{o.numero}
                          </Link>{" "}
                          <span className="text-gray-900">{o.clientes?.nombre}</span>
                          <p className="text-xs text-gray-500">
                            {fechaCorta(diaBogota(o.fecha_cobro))}
                            {o.reparacion_aceptada ? "" : " · solo revisión"}
                          </p>
                        </td>
                        <td className="px-3 py-2 text-right">{formatoCOP(o.valor_mano_obra)}</td>
                        <td className="hidden px-3 py-2 text-right sm:table-cell">{formatoCOP(o.total_cobrado)}</td>
                        <td className="py-2 pl-3 text-right font-semibold">{formatoCOP(o.comision_tecnico ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-gray-200 font-bold">
                      <td className="py-2 pr-3" colSpan={2}>
                        Total
                      </td>
                      <td className="hidden sm:table-cell" />
                      <td className="py-2 pl-3 text-right">{formatoCOP(total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <p className="text-sm text-gray-500">Este técnico no tiene órdenes cobradas en esas fechas.</p>
            )}
            <p className="mt-3 text-xs text-gray-500">
              La comisión de cada orden queda fija el día que se cobra, así cambies después la regla del técnico.
            </p>
          </Tarjeta>
        </>
      )}
    </div>
  );
}
