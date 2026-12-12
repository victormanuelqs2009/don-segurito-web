"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeErrorDb } from "@/lib/errores";
import { aPesos, deInputFechaHora, ETAPAS_TECNICO, requiereComprobante } from "@/lib/formato";
import type { Etapa, MetodoPago, TipoEquipo } from "@/lib/tipos";

export interface EstadoAccion {
  error?: string;
  ok?: string;
}

const ETAPAS_VALIDAS: Etapa[] = [
  "lead_nuevo",
  "revision_agendada",
  "revisado",
  "cotizado",
  "reparacion_aprobada",
  "terminado",
  "cobrado",
  "perdido",
];

function refrescar(id: string) {
  revalidatePath(`/ordenes/${id}`);
  revalidatePath("/ordenes");
  revalidatePath("/");
}

/** Cambia la etapa (sin cobrar ni perder: esas tienen su propio formulario). */
export async function moverEtapa(id: string, etapa: Etapa): Promise<EstadoAccion> {
  const usuario = await requireUsuario();
  if (!ETAPAS_VALIDAS.includes(etapa) || etapa === "cobrado" || etapa === "perdido") {
    return { error: "Para cobrar o marcar como perdida usa el formulario de la orden." };
  }
  if (usuario.rol !== "admin" && !ETAPAS_TECNICO.includes(etapa)) {
    return { error: "No puedes mover la orden a esa etapa." };
  }
  const supabase = await createClient();
  const { error, count } = await supabase.from("ordenes").update({ etapa }, { count: "exact" }).eq("id", id);
  if (error) return { error: mensajeDeErrorDb(error) };
  if (!count) return { error: "No se encontró la orden o no tienes permiso." };
  refrescar(id);
  return { ok: "Etapa actualizada." };
}

export async function cambiarEtapaForm(id: string, _prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  return moverEtapa(id, String(formData.get("etapa")) as Etapa);
}

/** Datos de agenda y asignación (solo admin). */
export async function guardarAsignacion(id: string, _prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await requireAdmin();
  const supabase = await createClient();
  const tecnico_id = String(formData.get("tecnico_id") ?? "") || null;
  const fecha_revision = deInputFechaHora(String(formData.get("fecha_revision") ?? ""));
  const cambios: Record<string, unknown> = {
    tecnico_id,
    fecha_revision,
    campana_id: String(formData.get("campana_id") ?? "") || null,
    tipo_equipo: (String(formData.get("tipo_equipo") ?? "") || "lavadora") as TipoEquipo,
    equipo_o_problema: String(formData.get("equipo_o_problema") ?? "").trim(),
  };
  if (!cambios.equipo_o_problema) return { error: "Describe el equipo o problema." };

  const { data: actual } = await supabase.from("ordenes").select("etapa").eq("id", id).single();
  // Al asignar técnico y fecha a un lead nuevo, queda como revisión agendada.
  if (actual?.etapa === "lead_nuevo" && tecnico_id && fecha_revision) cambios.etapa = "revision_agendada";

  const { error } = await supabase.from("ordenes").update(cambios).eq("id", id);
  if (error) return { error: mensajeDeErrorDb(error) };
  refrescar(id);
  return { ok: cambios.etapa ? "Guardado. La orden pasó a Revisión agendada." : "Guardado." };
}

/** Diagnóstico, trabajo y mano de obra (admin y técnico asignado). */
export async function guardarTrabajo(id: string, _prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await requireUsuario();
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("ordenes")
    .update(
      {
        diagnostico: String(formData.get("diagnostico") ?? "").trim() || null,
        descripcion_trabajo: String(formData.get("descripcion_trabajo") ?? "").trim() || null,
        valor_mano_obra: aPesos(formData.get("valor_mano_obra")),
      },
      { count: "exact" },
    )
    .eq("id", id);
  if (error) return { error: mensajeDeErrorDb(error) };
  if (!count) return { error: "No se encontró la orden o no tienes permiso." };
  refrescar(id);
  return { ok: "Guardado." };
}

/** Cobrar la orden. La captura ya se subió a Storage desde el navegador. */
export async function cobrarOrden(id: string, _prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await requireUsuario();
  const metodo = String(formData.get("metodo_pago") ?? "") as MetodoPago;
  const comprobante = String(formData.get("comprobante_pago_path") ?? "") || null;
  if (!metodo) return { error: "Elige el método de pago." };
  if (requiereComprobante(metodo) && !comprobante) return { error: "Sube la captura de la transferencia." };
  if (comprobante && !comprobante.startsWith(`${id}/`)) return { error: "La captura no corresponde a esta orden." };

  const supabase = await createClient();
  const { error, count } = await supabase
    .from("ordenes")
    .update({ etapa: "cobrado", metodo_pago: metodo, comprobante_pago_path: comprobante }, { count: "exact" })
    .eq("id", id);
  if (error) return { error: mensajeDeErrorDb(error) };
  if (!count) return { error: "No se encontró la orden o no tienes permiso." };
  refrescar(id);
  return { ok: "¡Orden cobrada!" };
}

/** Marcar como perdida (solo admin). */
export async function marcarPerdida(id: string, _prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await requireAdmin();
  const motivo = String(formData.get("motivo_perdida") ?? "").trim();
  if (!motivo) return { error: "Escribe el motivo." };
  const supabase = await createClient();
  const { error } = await supabase.from("ordenes").update({ etapa: "perdido", motivo_perdida: motivo }).eq("id", id);
  if (error) return { error: mensajeDeErrorDb(error) };
  refrescar(id);
  return { ok: "Orden marcada como perdida." };
}

/** Reabrir una orden cobrada o perdida (solo admin). Vuelve a "terminado" o "lead_nuevo". */
export async function reabrirOrden(id: string): Promise<void> {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase.from("ordenes").select("etapa").eq("id", id).single();
  const etapa: Etapa = data?.etapa === "cobrado" ? "terminado" : "lead_nuevo";
  await supabase.from("ordenes").update({ etapa, metodo_pago: null, comprobante_pago_path: null }).eq("id", id);
  refrescar(id);
  redirect(`/ordenes/${id}`);
}

/** Agregar un repuesto (admin o técnico asignado, con la orden abierta). */
export async function agregarRepuesto(ordenId: string, _prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await requireUsuario();
  const descripcion = String(formData.get("descripcion") ?? "").trim();
  const cantidad = Math.max(1, Math.round(Number(formData.get("cantidad") ?? 1)) || 1);
  if (!descripcion) return { error: "Escribe qué repuesto es." };
  const supabase = await createClient();
  const { error } = await supabase.from("orden_repuestos").insert({
    orden_id: ordenId,
    descripcion,
    cantidad,
    precio_cliente: aPesos(formData.get("precio_cliente")),
    costo_negocio: aPesos(formData.get("costo_negocio")),
  });
  if (error) return { error: mensajeDeErrorDb(error) };
  refrescar(ordenId);
  return { ok: "Repuesto agregado." };
}

export async function borrarRepuesto(ordenId: string, repuestoId: string): Promise<EstadoAccion> {
  await requireUsuario();
  const supabase = await createClient();
  const { error, count } = await supabase.from("orden_repuestos").delete({ count: "exact" }).eq("id", repuestoId);
  if (error) return { error: mensajeDeErrorDb(error) };
  if (!count) return { error: "No se pudo borrar (¿la orden ya está cerrada?)." };
  refrescar(ordenId);
  return {};
}

/** Registrar una foto ya subida a Storage. */
export async function registrarFoto(ordenId: string, path: string, descripcion: string | null): Promise<EstadoAccion> {
  await requireUsuario();
  if (!path.startsWith(`${ordenId}/`)) return { error: "Ruta de foto inválida." };
  const supabase = await createClient();
  const { error } = await supabase.from("orden_fotos").insert({ orden_id: ordenId, storage_path: path, descripcion });
  if (error) {
    await supabase.storage.from("orden-fotos").remove([path]);
    return { error: mensajeDeErrorDb(error) };
  }
  refrescar(ordenId);
  return {};
}

export async function borrarFoto(ordenId: string, fotoId: string): Promise<EstadoAccion> {
  await requireUsuario();
  const supabase = await createClient();
  const { data: foto } = await supabase.from("orden_fotos").select("storage_path").eq("id", fotoId).maybeSingle();
  if (!foto) return { error: "Foto no encontrada." };
  const { error, count } = await supabase.from("orden_fotos").delete({ count: "exact" }).eq("id", fotoId);
  if (error) return { error: mensajeDeErrorDb(error) };
  if (!count) return { error: "No se pudo borrar (¿la orden ya está cerrada?)." };
  await supabase.storage.from("orden-fotos").remove([foto.storage_path]);
  refrescar(ordenId);
  return {};
}

/** Reprogramar una cita (solo admin): fecha y técnico. */
export async function reprogramarCita(ordenId: string, fechaIso: string | null, tecnicoId?: string | null): Promise<EstadoAccion> {
  await requireAdmin();
  const supabase = await createClient();
  const cambios: Record<string, unknown> = { fecha_revision: fechaIso };
  if (tecnicoId !== undefined) cambios.tecnico_id = tecnicoId;
  const { data: actual } = await supabase.from("ordenes").select("etapa, tecnico_id").eq("id", ordenId).single();
  const tecnicoFinal = tecnicoId !== undefined ? tecnicoId : actual?.tecnico_id;
  if (actual?.etapa === "lead_nuevo" && fechaIso && tecnicoFinal) cambios.etapa = "revision_agendada";
  const { error } = await supabase.from("ordenes").update(cambios).eq("id", ordenId);
  if (error) return { error: mensajeDeErrorDb(error) };
  refrescar(ordenId);
  revalidatePath("/agenda");
  return { ok: "Cita guardada." };
}

/** Cédula del cliente de la orden (admin o técnico asignado con la orden abierta). */
export async function guardarCedulaCliente(id: string, _prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await requireUsuario();
  const cedula = String(formData.get("cedula") ?? "").trim();
  if (cedula && !/^[0-9A-Za-z.\- ]{3,20}$/.test(cedula)) return { error: "Revisa la cédula: solo números, puntos o guiones." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("guardar_cedula_cliente", { p_orden_id: id, p_cedula: cedula });
  if (error) return { error: mensajeDeErrorDb(error) };
  refrescar(id);
  return { ok: "Cédula guardada." };
}

/** Registra un abono del cliente (queda en el historial con su método de pago). */
export async function registrarAbono(id: string, _prev: EstadoAccion, formData: FormData): Promise<EstadoAccion> {
  await requireUsuario();
  const valor = aPesos(formData.get("valor"));
  const metodo = String(formData.get("metodo") ?? "") as MetodoPago;
  if (!valor) return { error: "Escribe el valor del abono." };
  if (!metodo) return { error: "Elige cómo pagó: efectivo, transferencia, Nequi o Daviplata." };
  const supabase = await createClient();
  const { error } = await supabase.from("orden_pagos").insert({ orden_id: id, valor, metodo });
  if (error) return { error: mensajeDeErrorDb(error) };
  refrescar(id);
  return { ok: "Abono guardado. Ya puedes descargar o enviar su orden de servicio." };
}

/** Borra un abono mal registrado (solo admin). */
export async function borrarAbono(ordenId: string, pagoId: string): Promise<void> {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("orden_pagos").delete().eq("id", pagoId).eq("orden_id", ordenId);
  refrescar(ordenId);
}
