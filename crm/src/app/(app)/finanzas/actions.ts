"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeErrorDb } from "@/lib/errores";
import { aPesos } from "@/lib/formato";
import { metaConfigurado, sincronizarMeta } from "@/lib/meta";

export interface EstadoGasto {
  error?: string;
  ok?: string;
}

const CATEGORIAS = ["pauta", "transporte", "herramientas", "otros"];

export async function crearGasto(_prev: EstadoGasto, formData: FormData): Promise<EstadoGasto> {
  await requireAdmin();
  const fecha = String(formData.get("fecha") ?? "");
  const categoria = String(formData.get("categoria") ?? "");
  const valor = aPesos(formData.get("valor"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: "Elige la fecha." };
  if (!CATEGORIAS.includes(categoria)) return { error: "Elige la categoría." };
  if (valor <= 0) return { error: "Escribe el valor." };
  const campana = String(formData.get("campana_id") ?? "") || null;
  if (categoria === "pauta" && !campana) return { error: "Para gasto en pauta elige la campaña (así se calcula el ROAS)." };

  const supabase = await createClient();
  const { error } = await supabase.from("gastos").insert({
    fecha,
    categoria,
    valor,
    campana_id: categoria === "pauta" ? campana : null,
    nota: String(formData.get("nota") ?? "").trim() || null,
    origen: "manual",
  });
  if (error) return { error: mensajeDeErrorDb(error) };
  revalidatePath("/finanzas");
  revalidatePath("/campanas");
  return { ok: "Gasto registrado." };
}

export async function borrarGasto(id: string): Promise<EstadoGasto> {
  await requireAdmin();
  const supabase = await createClient();
  const { error, count } = await supabase.from("gastos").delete({ count: "exact" }).eq("id", id).eq("origen", "manual");
  if (error) return { error: mensajeDeErrorDb(error) };
  if (!count) return { error: "No se pudo borrar (los gastos traídos de Meta no se borran a mano)." };
  revalidatePath("/finanzas");
  revalidatePath("/campanas");
  return {};
}

export async function sincronizarMetaAhora(): Promise<{ ok: boolean; mensaje: string }> {
  await requireAdmin();
  if (!metaConfigurado()) {
    return { ok: false, mensaje: "Meta Ads aún no está conectado. Sigue la guía de la Fase 5 para poner el token en Vercel." };
  }
  const r = await sincronizarMeta(await createClient(), "manual");
  revalidatePath("/finanzas");
  revalidatePath("/campanas");
  return r;
}

export async function vincularMeta(
  nivel: "campaign" | "adset" | "ad",
  metaId: string,
  campanaId: string | null,
): Promise<{ error?: string }> {
  await requireAdmin();
  if (!["campaign", "adset", "ad"].includes(nivel) || !metaId) return { error: "Datos inválidos." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("vincular_meta", { p_nivel: nivel, p_meta_id: metaId, p_campana_id: campanaId });
  if (error) return { error: mensajeDeErrorDb(error) };
  revalidatePath("/finanzas");
  revalidatePath("/campanas");
  return {};
}
