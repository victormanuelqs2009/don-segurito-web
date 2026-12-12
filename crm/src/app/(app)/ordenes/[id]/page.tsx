import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { whatsappConfigurado } from "@/lib/whatsapp";
import { EQUIPOS, formatoCOP, formatoFechaCorta, formatoFechaHora, formatoHora, formatoTelefono, METODOS_PAGO, totalAlCobrar } from "@/lib/formato";
import type { MetodoPago } from "@/lib/tipos";
import type { Campana, Cliente, Orden, TecnicoResumen } from "@/lib/tipos";
import { BotonWhatsApp, IconoEquipo, InsigniaEtapa, MensajeOk, PuntoTecnico, Tarjeta, Volver, claseBotonSecundario } from "@/components/ui";
import { Icono } from "@/components/icono";
import { borrarAbono, reabrirOrden } from "../actions";
import { CambioEtapa, FormAsignacion, FormCedula, FormPerdida, FormTrabajo, PanelCobro } from "./formularios";
import { Fotos, Repuestos, type Foto, type Repuesto } from "./repuestos-fotos";
import { BotonesPDF } from "./compartir-comprobante";
import { PestanasOrden } from "./pestanas";

export const metadata: Metadata = { title: "Orden" };

type OrdenDetalle = Orden & {
  clientes: Cliente | null;
  tecnicos: { nombre: string; color: string } | null;
  campanas: { nombre: string } | null;
};

const AVISOS: Record<string, string> = {
  "lead-creado": "Lead guardado. Ahora asígnale técnico y fecha para agendar la revisión.",
  "orden-desde-chat": "Orden creada desde el chat de WhatsApp. Ya aparece en la agenda y en el tablero.",
  "lead-cliente-existente": "Ese teléfono ya estaba en Contactos: se le creó una orden nueva con sus datos.",
};

export default async function OrdenPage({ params, searchParams }: PageProps<"/ordenes/[id]">) {
  const usuario = await requireUsuario();
  const esAdmin = usuario.rol === "admin";
  const whatsappDirecto = esAdmin && whatsappConfigurado();
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();

  // Todas las consultas van en paralelo: cada ida y vuelta a Supabase cuenta.
  const [{ data: orden }, tecnicos, campanas, repuestos, filasFotos, filasPagos] = await Promise.all([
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
    supabase
      .from("orden_pagos")
      .select("id, valor, metodo, created_at")
      .eq("orden_id", id)
      .order("created_at")
      .returns<{ id: string; valor: number; metodo: MetodoPago; created_at: string }[]>(),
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
  const pagos = filasPagos.data ?? [];
  const cobrada = orden.etapa === "cobrado";
  const huboReparacion = orden.valor_mano_obra > 0 || orden.total_repuestos_cliente > 0;
  const total = cobrada ? orden.total_cobrado : totalAlCobrar(orden);
  const saldo = cobrada ? 0 : Math.max(0, total - orden.abono);
  const aviso = typeof sp.aviso === "string" ? AVISOS[sp.aviso] : undefined;
  const metodo = METODOS_PAGO.find((m) => m.valor === orden.metodo_pago)?.nombre;
  const nombreCorto = cliente?.nombre.split(" ")[0] ?? "";
  const mensajeCita = orden.fecha_revision
    ? `Hola ${nombreCorto}, te escribimos de Don Segurito para confirmar la revisión de tu ${EQUIPOS[orden.tipo_equipo].toLowerCase()} el ${formatoFechaHora(orden.fecha_revision)}.`
    : `Hola ${nombreCorto}, te escribimos de Don Segurito sobre tu ${EQUIPOS[orden.tipo_equipo].toLowerCase()}.`;

  const pestanaInicial =
    orden.etapa === "lead_nuevo" && esAdmin
      ? "detalles"
      : ["reparacion_aprobada", "terminado", "cobrado"].includes(orden.etapa)
        ? "pagos"
        : "trabajo";
  const direccion = cliente ? [cliente.direccion, cliente.barrio].filter(Boolean).join(" · ") : "";
  const nRepuestos = (repuestos.data ?? []).length;

  const panelTrabajo = (
    <>
      <Tarjeta titulo="Diagnóstico y valor del servicio">
        <FormTrabajo orden={orden} editable={puedeEditarTrabajo} />
      </Tarjeta>
      <Tarjeta titulo={`Repuestos${nRepuestos ? ` (${nRepuestos})` : ""}`}>
        <Repuestos ordenId={orden.id} repuestos={repuestos.data ?? []} editable={abierta || esAdmin} />
      </Tarjeta>
      <Tarjeta titulo={`Fotos (${fotos.length})`}>
        <Fotos ordenId={orden.id} fotos={fotos} editable={abierta || esAdmin} />
      </Tarjeta>
    </>
  );

  const panelPagos = (
        <Tarjeta titulo="Pagos y orden de servicio">
          <dl className="space-y-1.5 text-sm">
            {!huboReparacion && <Fila nombre="Revisión (se cobra solo si no se repara)" valor={formatoCOP(orden.valor_revision_cobrado)} />}
            <Fila nombre="Valor del servicio" valor={formatoCOP(orden.valor_mano_obra)} />
            <Fila nombre="Repuestos" valor={formatoCOP(orden.total_repuestos_cliente)} />
            <div className="border-t border-gray-100 pt-1.5">
              <Fila nombre="Total" valor={formatoCOP(total)} fuerte />
            </div>
            {pagos.length > 0 && <Fila nombre="Abonado" valor={`- ${formatoCOP(orden.abono)}`} />}
            {cobrada ? (
              <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">
                Cobrada el {formatoFechaHora(orden.fecha_cobro)}
                {metodo && orden.metodo_pago !== "otro" ? ` · saldo pagado con ${metodo}` : ""}
              </p>
            ) : (
              <div className="mt-2 flex items-baseline justify-between rounded-xl bg-tinta px-3.5 py-3 text-white">
                <span className="text-sm font-semibold">Saldo por cobrar</span>
                <span className="text-xl font-extrabold tabular-nums">{formatoCOP(saldo)}</span>
              </div>
            )}
          </dl>
          {esAdmin && (
            <dl className="mt-3 space-y-1 rounded-lg bg-gray-50 p-2 text-xs text-gray-500">
              <Fila nombre="Costo de repuestos" valor={formatoCOP(orden.costo_repuestos)} />
              {orden.comision_tecnico !== null && <Fila nombre="Comisión técnico (congelada)" valor={formatoCOP(orden.comision_tecnico)} />}
              {cobrada && (
                <Fila nombre="Utilidad de la orden" valor={formatoCOP(orden.total_cobrado - orden.costo_repuestos - (orden.comision_tecnico ?? 0))} />
              )}
            </dl>
          )}

          {pagos.length > 0 && (
            <div className="mt-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-gray-500">Abonos</p>
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                {pagos.map((p, i) => (
                  <li key={p.id} className="flex items-center gap-2 py-1.5 pl-3 pr-1">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-gray-900 tabular-nums">{formatoCOP(p.valor)}</p>
                      <p className="truncate text-xs text-gray-500">
                        {p.metodo === "otro" ? "Registrado antes" : METODOS_PAGO.find((m) => m.valor === p.metodo)?.nombre} · {formatoFechaCorta(p.created_at)}, {formatoHora(p.created_at)}
                      </p>
                    </div>
                    {cliente && (
                      <BotonesPDF
                        compacto
                        directo={whatsappDirecto ? { ordenId: orden.id, pagoId: p.id } : undefined}
                        url={`/ordenes/${orden.id}/orden-servicio?pago=${p.id}`}
                        archivo={`abono-${orden.numero}-${i + 1}-don-segurito.pdf`}
                        telefono={cliente.telefono_whatsapp}
                        mensaje={`Hola ${nombreCorto}, te compartimos el recibo de tu abono de ${formatoCOP(p.valor)} a la orden de servicio N.º ${orden.numero} de Don Segurito.`}
                      />
                    )}
                    {esAdmin && abierta && (
                      <form action={borrarAbono.bind(null, orden.id, p.id)}>
                        <button aria-label="Borrar abono" title="Borrar abono" className="flex h-10 w-10 items-center justify-center rounded-xl text-gray-400 hover:bg-rose-50 hover:text-rose-600">
                          <Icono nombre="basura" className="h-5 w-5" />
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {abierta && ["revisado", "cotizado", "reparacion_aprobada", "terminado"].includes(orden.etapa) && (
            <div className="mt-4">
              {huboReparacion ? (
                <PanelCobro orden={orden} saldo={saldo} />
              ) : (
                <>
                  <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    Para recibir abonos, primero pon el valor del servicio o los repuestos. Si no se repara, cobra solo la revisión.
                  </p>
                  <PanelCobro orden={orden} saldo={saldo} soloCobro />
                </>
              )}
            </div>
          )}

          {comprobante.data?.signedUrl && (
            <a href={comprobante.data.signedUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-medium text-marca">
              Ver captura del pago final
            </a>
          )}

          {cliente && (
            <div className="mt-5 space-y-4 border-t border-gray-100 pt-4">
              <div>
                <p className="mb-2 text-sm font-bold text-gray-900">Orden de servicio</p>
                <p className="mb-2 text-xs text-gray-500">
                  {cobrada
                    ? "Muestra el servicio como pagado."
                    : "Con el valor, los abonos, el saldo y la cuenta para transferir. Cuando se cobre, la misma orden sale como pagada."}
                </p>
                <BotonesPDF
                  directo={whatsappDirecto ? { ordenId: orden.id } : undefined}
                  url={`/ordenes/${orden.id}/orden-servicio`}
                  archivo={`orden-servicio-${orden.numero}-don-segurito.pdf`}
                  telefono={cliente.telefono_whatsapp}
                  mensaje={
                    cobrada
                      ? `Hola ${nombreCorto}, te compartimos la orden de servicio N.º ${orden.numero} de Don Segurito, pagada por ${formatoCOP(total)}. ¡Gracias por confiar en nosotros!`
                      : `Hola ${nombreCorto}, te compartimos la orden de servicio N.º ${orden.numero} de Don Segurito por ${formatoCOP(total)}, con los abonos, el saldo y la cuenta para transferir.`
                  }
                />
              </div>
            </div>
          )}
        </Tarjeta>
  );

  const panelDetalles = (
    <>
      {cliente && (
        <Tarjeta titulo="Cliente">
          <Link href={`/clientes/${cliente.id}`} className="font-bold text-marca hover:underline">
            {cliente.nombre} →
          </Link>
          <p className="text-sm text-gray-600">{formatoTelefono(cliente.telefono_whatsapp)}</p>
          {direccion && <p className="text-sm text-gray-600">{direccion}</p>}
          {cliente.cedula && !(abierta || esAdmin) && <p className="text-sm text-gray-600">C.C. {cliente.cedula}</p>}
          {(abierta || esAdmin) && <FormCedula ordenId={orden.id} cedula={cliente.cedula} />}
        </Tarjeta>
      )}
      {esAdmin && (
        <Tarjeta titulo="Agenda y asignación">
          {orden.campanas && <p className="mb-3 text-sm text-gray-500">Llegó por la campaña: {orden.campanas.nombre}</p>}
          <FormAsignacion orden={orden} tecnicos={tecnicos.data ?? []} campanas={campanas.data ?? []} />
        </Tarjeta>
      )}
      {esAdmin && abierta && (
        <Tarjeta titulo="¿Se perdió?">
          <FormPerdida orden={orden} />
        </Tarjeta>
      )}
      {!abierta && esAdmin && (
        <form action={reabrirOrden.bind(null, orden.id)} className="tarjeta p-4">
          <button className="text-sm font-semibold text-marca">
            Reabrir orden ({orden.etapa === "cobrado" ? "vuelve a Terminado y anula el cobro" : "vuelve a Lead nuevo"})
          </button>
        </form>
      )}
    </>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Volver href="/ordenes" texto="Órdenes" />

      {/* Lo principal: quién, qué, cuándo, y qué sigue */}
      <section className="tarjeta overflow-hidden">
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-gray-500">
              <IconoEquipo tipo={orden.tipo_equipo} className="h-8 w-8" />
              <span className="truncate">
                #{orden.numero} · {EQUIPOS[orden.tipo_equipo]}
              </span>
            </p>
            <InsigniaEtapa etapa={orden.etapa} />
          </div>
          <h1 className="mt-2 text-xl font-extrabold leading-tight text-gray-900">{cliente?.nombre ?? "Sin cliente"}</h1>
          <p className="mt-0.5 text-[15px] text-gray-600">{orden.equipo_o_problema}</p>

          <ul className="mt-3 space-y-1.5 text-sm text-gray-700">
            <li className="flex items-center gap-2">
              {orden.tecnicos ? (
                <>
                  <PuntoTecnico color={orden.tecnicos.color} /> {orden.tecnicos.nombre}
                </>
              ) : (
                <span className="font-semibold text-amber-700">Sin técnico asignado</span>
              )}
            </li>
            {orden.fecha_revision && (
              <li className="flex items-center gap-2">
                <Icono nombre="calendario" className="h-4 w-4 shrink-0 text-gray-400" /> {formatoFechaHora(orden.fecha_revision)}
              </li>
            )}
            {direccion && (
              <li className="flex items-start gap-2">
                <Icono nombre="ubicacion" className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${direccion}, Cali`)}`} target="_blank" rel="noopener noreferrer" className="text-marca">
                  {direccion}
                </a>
              </li>
            )}
          </ul>

          {cliente && (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <BotonWhatsApp telefono={cliente.telefono_whatsapp} mensaje={mensajeCita} texto="WhatsApp" />
              <a href={`tel:+${cliente.telefono_whatsapp}`} className={`${claseBotonSecundario} min-h-11 px-3.5 py-2 text-sm`}>
                <Icono nombre="telefono" className="h-4.5 w-4.5" />
                Llamar
              </a>
            </div>
          )}
        </div>

        {(huboReparacion || cobrada) && (
          <a href="#pagos" className="flex items-center justify-between border-t border-gray-100 bg-gray-50 px-4 py-3 text-sm">
            <span className="text-gray-600">
              Total <b className="text-gray-900 tabular-nums">{formatoCOP(total)}</b>
            </span>
            {cobrada ? (
              <span className="font-bold text-emerald-700">Pagada ✓</span>
            ) : (
              <span className="text-gray-600">
                Saldo <b className="text-base text-gray-900 tabular-nums">{formatoCOP(saldo)}</b>
              </span>
            )}
          </a>
        )}

        {(abierta || orden.etapa === "perdido") && (
          <div className="border-t border-gray-100 p-4">
            <CambioEtapa orden={orden} esAdmin={esAdmin} />
            {orden.etapa === "perdido" && orden.motivo_perdida && <p className="text-sm text-rose-700">Motivo: {orden.motivo_perdida}</p>}
          </div>
        )}
      </section>

      <MensajeOk texto={aviso} />

      <PestanasOrden
        inicial={pestanaInicial}
        pestanas={[
          { id: "trabajo", titulo: "Trabajo", nota: fotos.length || nRepuestos ? `${nRepuestos} rep. · ${fotos.length} fotos` : undefined, contenido: panelTrabajo },
          { id: "pagos", titulo: "Pagos", nota: cobrada ? "pagada" : huboReparacion ? `saldo ${formatoCOP(saldo)}` : undefined, contenido: panelPagos },
          { id: "detalles", titulo: "Detalles", contenido: panelDetalles },
        ]}
      />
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
