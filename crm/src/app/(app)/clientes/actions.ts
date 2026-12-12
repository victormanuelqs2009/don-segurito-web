"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeErrorDb } from "@/lib/errores";
import type { TipoEquipo } from "@/lib/tipos";

export interface EstadoCliente {
  error?: string;
  ok?: string;
}

export async function guardarCliente(id: string, _prev: EstadoCliente, formData: FormData): Promise<EstadoCliente> {
  await requireAdmin();
  const txt = (k: string) => String(formData.get(k) ?? "").trim() || null;
  const nombre = txt("nombre");
  const telefono = txt("telefono_whatsapp");
  if (!nombre || !telefono) return { error: "Nombre y teléfono son obligatorios." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("clientes")
    .update({
      nombre,
      telefono_whatsapp: telefono,
      direccion: txt("direccion"),
      barrio: txt("barrio"),
      cedula: txt("cedula"),
      notas: txt("notas"),
      campana_id: txt("campana_id"),
    })
    .eq("id", id);
  if (error) return { error: mensajeDeErrorDb(error) };
  revalidatePath(`/clientes/${id}`);
  return { ok: "Contacto guardado." };
}

/** Nueva orden para un cliente existente (usa crear_lead con su teléfono). */
export async function nuevaOrdenCliente(id: string, _prev: EstadoCliente, formData: FormData): Promise<EstadoCliente> {
  await requireAdmin();
  const problema = String(formData.get("problema") ?? "").trim();
  if (!problema) return { error: "Describe el equipo o problema." };
  const supabase = await createClient();
  const { data: c } = await supabase.from("clientes").select("nombre, telefono_whatsapp, campana_id").eq("id", id).single();
  if (!c) return { error: "Contacto no encontrado." };
  const { data, error } = await supabase
    .rpc("crear_lead", {
      p_nombre: c.nombre,
      p_telefono: c.telefono_whatsapp,
      p_campana_id: String(formData.get("campana_id") ?? "") || c.campana_id,
      p_tipo_equipo: (String(formData.get("tipo_equipo") ?? "") || "lavadora") as TipoEquipo,
      p_problema: problema,
    })
    .single<{ orden_id: string }>();
  if (error || !data) return { error: mensajeDeErrorDb(error) };
  redirect(`/ordenes/${data.orden_id}`);
}
