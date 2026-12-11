import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EQUIPOS, formatoCOP, formatoFechaHora, formatoTelefono, METODOS_PAGO, totalAlCobrar } from "@/lib/formato";
import type { Campana, Cliente, Orden, TecnicoResumen } from "@/lib/tipos";
import { BotonWhatsApp, IconoEquipo, InsigniaEtapa, MensajeOk, PuntoTecnico, Tarjeta, Volver, claseBotonSecundario } from "@/components/ui";
import { Icono } from "@/components/icono";
import { reabrirOrden } from "../actions";
import { CambioEtapa, FormAsignacion, FormCobro, FormOrdenServicio, FormPerdida, FormTrabajo } from "./formularios";
import { Fotos, Repuestos, type Foto, type Repuesto } from "./repuestos-fotos";
import { CompartirComprobante } from "./compartir-comprobante";

export const metadata: Metadata = { title: "Orden" };

type OrdenDetalle = Orden & {
  clientes: Cliente | null;
  tecnicos: { nombre: string; color: string } | null;
  campanas: { nombre: string } | null;
};

const AVISOS: Record<string, string> = {
  "lead-creado": "Lead guardado. Ahora asígnale técnico y fecha para agendar la revisión.",
  "lead-cliente-existente": "Ese teléfono ya era cliente: se le creó una orden nueva con sus datos.",
};

export default async function OrdenPage({ params, searchParams }: PageProps<"/ordenes/[id]">) {
  const usuario = await requireUsuario();
  const esAdmin = usuario.rol === "admin";
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();

  // Todas las consultas van en paralelo: cada ida y vuelta a Supabase cuenta.
  const [{ data: orden }, tecnicos, campanas, repuestos, filasFotos] = await Promise.all([
    supabase
      .from("ordenes")
      .select("*, clientes(*), tecnicos(nombre, color), campanas(nombre)")
      .eq("id", id)
      .maybeSingle<OrdenDetalle>(),
    esAdmin
      ? supabase.from("tecnicos").select("id, nombre, color, activo").order("nombre").returns<TecnicoResumen[]>()
      : Promise.resolve({ data: [] as TecnicoResumen[] }),
    esAdmin
      ? supabase.from("campanas").select("id, nombre, plataforma, mensaje_whatsapp, activa").order("nombre").returns<Campana[]>()
      : Promise.resolve({ data: [] as Campana[] }),
    supabase
      .from("orden_repuestos")
      .select("id, descripcion, cantidad, precio_cliente, costo_negocio")
      .eq("orden_id", id)
      .order("created_at")
      .returns<Repuesto[]>(),
    supabase.from("orden_fotos").select("id, descripcion, storage_path").eq("orden_id", id).order("created_at"),
  ]);
  if (!orden) notFound();

  const rutas = (filasFotos.data ?? []).map((f) => f.storage_path);
  const [comprobante, firmadas] = await Promise.all([
    orden.comprobante_pago_path
      ? supabase.storage.from("orden-fotos").createSignedUrl(orden.comprobante_pago_path, 60 * 60)
      : Promise.resolve({ data: null }),
    rutas.length
      ? supabase.storage
          .from("orden-fotos")
          .createSignedUrls(rutas, 60 * 60)
          .then((r) => r.data ?? [])
      : Promise.resolve([] as { path: string | null; signedUrl: string }[]),
  ]);
  const fotos: Foto[] = (filasFotos.data ?? []).map((f) => ({
    id: f.id,
    descripcion: f.descripcion,
    url: firmadas.find((x) => x.path === f.storage_path)?.signedUrl ?? null,
  }));

  const cliente = orden.clientes;
  const abierta = orden.etapa !== "cobrado" && orden.etapa !== "perdido";
  const puedeEditarTrabajo = abierta || esAdmin;
  const aviso = typeof sp.aviso === "string" ? AVISOS[sp.aviso] : undefined;
  const metodo = METODOS_PAGO.find((m) => m.valor === orden.metodo_pago)?.nombre;
  const nombreCorto = cliente?.nombre.split(" ")[0] ?? "";
  const mensajeCita = orden.fecha_revision
    ? `Hola ${nombreCorto}, te escribimos de Don Segurito para confirmar la revisión de tu ${EQUIPOS[orden.tipo_equipo].toLowerCase()} el ${formatoFechaHora(orden.fecha_revision)}.`
    : `Hola ${nombreCorto}, te escribimos de Don Segurito sobre tu ${EQUIPOS[orden.tipo_equipo].toLowerCase()}.`;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Volver href="/ordenes" texto="Órdenes" />

      <div className="flex items-start gap-3">
        <IconoEquipo tipo={orden.tipo_equipo} className="mt-1" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-500">
            Orden #{orden.numero} · {EQUIPOS[orden.tipo_equipo]}
          </p>
          <h1 className="text-2xl font-extrabold text-gray-900">{orden.equipo_o_problema}</h1>
        </div>
        <InsigniaEtapa etapa={orden.etapa} />
      </div>

      <MensajeOk texto={aviso} />

      {cliente && (
        <Tarjeta titulo="Cliente">
          <Link href={`/clientes/${cliente.id}`} className="text-lg font-bold text-marca hover:underline">
            {cliente.nombre}
          </Link>
          <p className="text-sm text-gray-600">{formatoTelefono(cliente.telefono_whatsapp)}</p>
          {(cliente.direccion || cliente.barrio) && (
            <p className="text-sm text-gray-600">{[cliente.direccion, cliente.barrio].filter(Boolean).join(" · ")}</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <BotonWhatsApp telefono={cliente.telefono_whatsapp} mensaje={mensajeCita} />
            <a href={`tel:+${cliente.telefono_whatsapp}`} className={`${claseBotonSecundario} min-h-11 px-3.5 py-2 text-sm`}>
              <Icono nombre="telefono" className="h-4.5 w-4.5" />
              Llamar
            </a>
          </div>
        </Tarjeta>
      )}

      <Tarjeta titulo="Etapa">
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600">
          {orden.tecnicos ? (
            <span className="flex items-center gap-1.5">
              <PuntoTecnico color={orden.tecnicos.color} /> {orden.tecnicos.nombre}
            </span>
          ) : (
            <span className="font-semibold text-amber-700">Sin técnico asignado</span>
          )}
          {orden.fecha_revision && (
            <span className="flex items-center gap-1.5">
              <Icono nombre="calendario" className="h-4 w-4 text-gray-400" /> {formatoFechaHora(orden.fecha_revision)}
            </span>
          )}
          {esAdmin && orden.campanas && <span>Campaña: {orden.campanas.nombre}</span>}
        </div>
        <CambioEtapa orden={orden} esAdmin={esAdmin} />
        {!abierta && esAdmin && (
          <form action={reabrirOrden.bind(null, orden.id)} className="mt-2">
            <button className="text-sm font-medium text-marca">
              Reabrir orden ({orden.etapa === "cobrado" ? "vuelve a Terminado y anula el cobro" : "vuelve a Lead nuevo"})
            </button>
          </form>
        )}
        {orden.etapa === "perdido" && orden.motivo_perdida && (
          <p className="mt-2 text-sm text-rose-700">Motivo: {orden.motivo_perdida}</p>
        )}
      </Tarjeta>

      {esAdmin && (
        <Tarjeta titulo="Agenda y asignación">
          <FormAsignacion orden={orden} tecnicos={tecnicos.data ?? []} campanas={campanas.data ?? []} />
        </Tarjeta>
      )}

      <Tarjeta titulo="Diagnóstico y trabajo">
        <FormTrabajo orden={orden} editable={puedeEditarTrabajo} />
      </Tarjeta>

      <Tarjeta titulo="Totales">
        <dl className="space-y-1.5 text-sm">
          <Fila
            nombre={orden.reparacion_aceptada ? "Revisión (no se cobra: aceptó la reparación)" : "Revisión"}
            valor={formatoCOP(orden.valor_revision_cobrado)}
            tachado={orden.reparacion_aceptada ? formatoCOP(orden.valor_revision) : undefined}
          />
          <Fila nombre="Mano de obra" valor={formatoCOP(orden.valor_mano_obra)} />
          <Fila nombre="Repuestos" valor={formatoCOP(orden.total_repuestos_cliente)} />
          <div className="border-t border-gray-100 pt-1.5">
            <Fila nombre="Total" valor={formatoCOP(orden.total_cobrado)} fuerte />
          </div>
          {esAdmin && (
            <div className="mt-2 space-y-1 rounded-lg bg-gray-50 p-2 text-xs text-gray-500">
              <Fila nombre="Costo de repuestos" valor={formatoCOP(orden.costo_repuestos)} />
              {orden.comision_tecnico !== null && <Fila nombre="Comisión técnico (congelada)" valor={formatoCOP(orden.comision_tecnico)} />}
              {orden.etapa === "cobrado" && (
                <Fila
                  nombre="Utilidad de la orden"
                  valor={formatoCOP(orden.total_cobrado - orden.costo_repuestos - (orden.comision_tecnico ?? 0))}
                />
              )}
            </div>
          )}
        </dl>
        {abierta && totalAlCobrar(orden) !== orden.total_cobrado && (
          <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
            Si el cliente acepta la reparación, la revisión no se cobra: el total queda en {formatoCOP(totalAlCobrar(orden))}.
          </p>
        )}
      </Tarjeta>

      <Tarjeta titulo="Repuestos">
        <Repuestos ordenId={orden.id} repuestos={repuestos.data ?? []} editable={abierta || esAdmin} />
      </Tarjeta>

      <Tarjeta titulo={`Fotos (${fotos.length})`}>
        <Fotos ordenId={orden.id} fotos={fotos} editable={abierta || esAdmin} />
      </Tarjeta>

      {cliente && ["reparacion_aprobada", "terminado", "cobrado"].includes(orden.etapa) && (
        <div id="orden-servicio">
          <Tarjeta titulo="Orden de servicio">
            <p className="mb-3 text-sm text-gray-600">
              Para el cliente cuando aprueba la reparación: datos del cliente y del técnico, el trabajo, el total, el abono, el saldo y la
              cuenta para transferir.
            </p>
            {(abierta || esAdmin) && (
              <div className="mb-4">
                <FormOrdenServicio orden={orden} cedula={cliente.cedula} total={totalAlCobrar(orden)} />
              </div>
            )}
            <CompartirComprobante
              tipo="orden-servicio"
              ordenId={orden.id}
              numero={orden.numero}
              telefono={cliente.telefono_whatsapp}
              nombreCliente={cliente.nombre}
              total={totalAlCobrar(orden)}
            />
          </Tarjeta>
        </div>
      )}

      {cliente && (
        <Tarjeta titulo="Comprobante de servicio">
          <CompartirComprobante
            ordenId={orden.id}
            numero={orden.numero}
            telefono={cliente.telefono_whatsapp}
            nombreCliente={cliente.nombre}
            total={orden.total_cobrado}
          />
        </Tarjeta>
      )}

      {orden.etapa === "cobrado" ? (
        <Tarjeta titulo="Cobro">
          <p className="text-sm text-gray-700">
            Cobrada el {formatoFechaHora(orden.fecha_cobro)} · {metodo ?? "—"}
          </p>
          {comprobante.data?.signedUrl && (
            <a href={comprobante.data.signedUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-medium text-marca">
              Ver captura del comprobante
            </a>
          )}
        </Tarjeta>
      ) : (
        abierta &&
        ["revisado", "cotizado", "reparacion_aprobada", "terminado"].includes(orden.etapa) && (
          <div id="cobro">
            <Tarjeta titulo="Cobro">
              <FormCobro orden={orden} />
            </Tarjeta>
          </div>
        )
      )}

      {esAdmin && abierta && (
        <div id="perdida">
          <Tarjeta titulo="¿Se perdió?">
            <FormPerdida orden={orden} />
          </Tarjeta>
        </div>
      )}
    </div>
  );
}

function Fila({ nombre, valor, fuerte, tachado }: { nombre: string; valor: string; fuerte?: boolean; tachado?: string }) {
  return (
    <div className={`flex justify-between gap-3 ${fuerte ? "text-base font-bold text-gray-900" : "text-gray-600"}`}>
      <dt>{nombre}</dt>
      <dd className="text-right">
        {tachado && <s className="mr-2 text-gray-400">{tachado}</s>}
        {valor}
      </dd>
    </div>
  );
}
