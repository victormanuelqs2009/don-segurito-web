"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeErrorDb } from "@/lib/errores";
import type { Plataforma } from "@/lib/tipos";

export interface EstadoCampana {
  error?: string;
  ok?: string;
}

/** Crea (id vacío) o actualiza una campaña. */
export async function guardarCampana(id: string | null, _prev: EstadoCampana, formData: FormData): Promise<EstadoCampana> {
  await requireAdmin();
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) return { error: "Escribe el nombre de la campaña." };
  const datos = {
    nombre,
    plataforma: (String(formData.get("plataforma") ?? "meta") || "meta") as Plataforma,
    mensaje_whatsapp: String(formData.get("mensaje_whatsapp") ?? "").trim() || null,
    activa: formData.get("activa") === "on",
  };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("campanas").update(datos).eq("id", id)
    : await supabase.from("campanas").insert(datos);
  if (error) return { error: mensajeDeErrorDb(error) };
  revalidatePath("/administracion");
  return { ok: id ? "Campaña actualizada." : "Campaña creada." };
}

export interface EstadoAdmin {
  error?: string;
  ok?: string;
}

/** Crea (id vacío) o actualiza un técnico. */
export async function guardarTecnico(id: string | null, _prev: EstadoAdmin, formData: FormData): Promise<EstadoAdmin> {
  const yo = await requireAdmin();
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) return { error: "Escribe el nombre del técnico." };
  const tipo = String(formData.get("tipo_comision") ?? "porcentaje_mano_obra");
  const valor = Number(String(formData.get("valor_comision") ?? "0").replace(/[^0-9]/g, "")) || 0;
  if (tipo === "porcentaje_mano_obra" && valor > 100) return { error: "El porcentaje no puede ser mayor a 100." };
  const profileId = String(formData.get("profile_id") ?? "") || null;
  if (profileId === yo.id) return { error: "No enlaces tu propio usuario de administrador como técnico." };

  const datos = {
    nombre,
    telefono: String(formData.get("telefono") ?? "").replace(/\D/g, "") || null,
    color: String(formData.get("color") ?? "#2563eb"),
    tipo_comision: tipo,
    valor_comision: valor,
    profile_id: profileId,
    activo: formData.get("activo") === "on",
  };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("tecnicos").update(datos).eq("id", id) : await supabase.from("tecnicos").insert(datos);
  if (error) {
    if (error.code === "23505") return { error: "Ese usuario ya está enlazado a otro técnico." };
    return { error: mensajeDeErrorDb(error) };
  }
  // El usuario enlazado queda con rol técnico y activo.
  if (profileId) await supabase.from("profiles").update({ rol: "tecnico", activo: true, nombre }).eq("id", profileId);
  revalidatePath("/administracion");
  return { ok: id ? "Técnico actualizado." : "Técnico creado." };
}

/** Cambia rol o estado de un usuario. */
export async function guardarUsuario(id: string, _prev: EstadoAdmin, formData: FormData): Promise<EstadoAdmin> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      nombre: String(formData.get("nombre") ?? "").trim() || undefined,
      rol: String(formData.get("rol") ?? "tecnico"),
      activo: formData.get("activo") === "on",
    })
    .eq("id", id);
  if (error) return { error: mensajeDeErrorDb(error) };
  revalidatePath("/administracion");
  return { ok: "Usuario actualizado." };
}
