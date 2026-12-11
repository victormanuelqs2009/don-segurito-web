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
