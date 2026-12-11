"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeErrorDb } from "@/lib/errores";
import type { TipoEquipo } from "@/lib/tipos";

export interface EstadoLead {
  error?: string;
  valores?: Record<string, string>;
}

export async function crearLead(_prev: EstadoLead, formData: FormData): Promise<EstadoLead> {
  await requireAdmin();
  const v = Object.fromEntries(
    ["nombre", "telefono", "campana_id", "tipo_equipo", "problema", "barrio", "direccion", "notas"].map((k) => [
      k,
      String(formData.get(k) ?? "").trim(),
    ]),
  );

  if (!v.nombre) return { error: "Escribe el nombre del cliente.", valores: v };
  if (v.telefono.replace(/\D/g, "").length < 7) return { error: "Escribe un teléfono válido.", valores: v };
  if (!v.problema) return { error: "Describe el equipo o el problema.", valores: v };

  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("crear_lead", {
      p_nombre: v.nombre,
      p_telefono: v.telefono,
      p_campana_id: v.campana_id || null,
      p_tipo_equipo: (v.tipo_equipo || "lavadora") as TipoEquipo,
      p_problema: v.problema,
      p_barrio: v.barrio || null,
      p_direccion: v.direccion || null,
      p_notas: v.notas || null,
    })
    .single<{ orden_id: string; cliente_id: string; cliente_existia: boolean }>();

  if (error || !data) return { error: mensajeDeErrorDb(error), valores: v };
  revalidatePath("/", "layout");
  redirect(`/ordenes/${data.orden_id}?aviso=${data.cliente_existia ? "lead-cliente-existente" : "lead-creado"}`);
}
