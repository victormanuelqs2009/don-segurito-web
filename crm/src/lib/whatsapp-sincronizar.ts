import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mensajeDeErrorDb } from "@/lib/errores";
import { LimiteKapso, conversacionesKapso, mensajeDeHistorial, mensajesKapso, paraImportar } from "@/lib/whatsapp";

const MAX_MENSAJES_POR_CHAT = 500;
/** Un chat se vuelve a traer si en Kapso tiene actividad más nueva que la guardada (con este margen). */
const MARGEN_MS = 2 * 60_000;

/** Trae los mensajes de un chat de Kapso y los guarda (los repetidos se ignoran). */
export async function importarConversacion(supabase: SupabaseClient, conv: Record<string, unknown>): Promise<number> {
  const id = typeof conv.id === "string" ? conv.id : null;
  if (!id) return 0;
  const lote: ReturnType<typeof paraImportar>[] = [];
  let despues: string | undefined;
  do {
    const p = await mensajesKapso(id, despues);
    for (const m of p.data) {
      const leido = mensajeDeHistorial(m, conv);
      if (leido) lote.push(paraImportar(leido));
    }
    despues = p.despues ?? undefined;
  } while (despues && lote.length < MAX_MENSAJES_POR_CHAT);
  if (!lote.length) return 0;
  const { data, error } = await supabase.rpc("wa_importar_historial", { p_mensajes: lote });
  if (error) throw new Error(mensajeDeErrorDb(error));
  return Number(data ?? 0);
}

/** Última actividad que Kapso informa para un chat (si la informa). */
function actividadKapso(conv: Record<string, unknown>): number | null {
  for (const k of ["last_active_at", "last_message_at", "updated_at"]) {
    const v = conv[k];
    if (typeof v === "string") {
      const t = Date.parse(v);
      if (!Number.isNaN(t)) return t;
    }
  }
  return null;
}

export interface ResultadoSincronizacion {
  chats: number;
  mensajes: number;
  /** true si paró por tiempo o por pausa de Kapso y quedan chats por revisar. */
  faltan: boolean;
  pausa?: boolean;
  error?: string;
}

/**
 * Sincroniza WhatsApp con Kapso: trae los chats que aún no están en el CRM,
 * los que se marcaron para volver a traer y los que tienen mensajes más nuevos
 * en Kapso (por ejemplo, escritos desde el celular mientras el webhook falló).
 * Para antes de `limiteMs` para no pasarse del tiempo de Vercel.
 */
export async function sincronizarWhatsApp(supabase: SupabaseClient, limiteMs: number): Promise<ResultadoSincronizacion> {
  const fin = Date.now() + limiteMs;
  const { data: guardados } = await supabase
    .from("wa_conversaciones")
    .select("kapso_conversacion_id, historial_at, ultimo_at")
    .not("kapso_conversacion_id", "is", null);
  const locales = new Map(
    (guardados ?? []).map((g) => [
      g.kapso_conversacion_id as string,
      { traido: !!g.historial_at, ultimo: g.ultimo_at ? Date.parse(g.ultimo_at as string) : 0 },
    ]),
  );

  const r: ResultadoSincronizacion = { chats: 0, mensajes: 0, faltan: false };
  let despues: string | undefined;
  try {
    do {
      const p = await conversacionesKapso(despues);
      for (const conv of p.data) {
        const id = typeof conv.id === "string" ? conv.id : null;
        if (!id) continue;
        const local = locales.get(id);
        const actividad = actividadKapso(conv);
        const alDia = local?.traido && (actividad === null || actividad <= local.ultimo + MARGEN_MS);
        if (alDia) continue;
        if (Date.now() > fin) return { ...r, faltan: true };
        r.mensajes += await importarConversacion(supabase, conv);
        r.chats++;
        await supabase.from("wa_conversaciones").update({ historial_at: new Date().toISOString() }).eq("kapso_conversacion_id", id);
      }
      despues = p.despues ?? undefined;
    } while (despues);
  } catch (e) {
    if (e instanceof LimiteKapso) return { ...r, faltan: true, pausa: true };
    return { ...r, faltan: true, error: e instanceof Error ? e.message : "No se pudo sincronizar." };
  }
  return r;
}
