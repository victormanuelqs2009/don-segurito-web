"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { generarPdfOrden } from "@/lib/pdf/generar-orden";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeErrorDb } from "@/lib/errores";
import {
  LimiteKapso,
  MEDIA_WA,
  conversacionesKapso,
  enviarAudio,
  enviarDocumento,
  enviarFoto,
  enviarTexto,
  mensajeDeHistorial,
  mensajesKapso,
  paraImportar,
  ventanaAbierta,
  whatsappConfigurado,
} from "@/lib/whatsapp";

export type ResultadoEnvio = { ok: true; wamid: string } | { ok: false; error: string };

const MAX_FOTO = 4 * 1024 * 1024;

export async function enviarMensaje(conversacionId: string, formData: FormData): Promise<ResultadoEnvio> {
  const usuario = await requireAdmin();
  if (!whatsappConfigurado()) return { ok: false, error: "WhatsApp aún no está conectado (faltan las llaves de Kapso en Vercel)." };

  const texto = String(formData.get("texto") ?? "").trim();
  const responderA = String(formData.get("responder_a") ?? "").trim() || null;
  const foto = formData.get("foto");
  const hayFoto = foto instanceof File && foto.size > 0;
  const audio = formData.get("audio");
  const hayAudio = audio instanceof File && audio.size > 0;
  if (hayAudio && (!/^audio\/(ogg|mpeg)/.test(audio.type) || audio.size > MAX_FOTO)) {
    return { ok: false, error: "La nota de voz es muy larga (máximo unos 5 minutos)." };
  }
  if (!texto && !hayFoto && !hayAudio) return { ok: false, error: "Escribe un mensaje o elige una foto." };
  if (texto.length > 4096) return { ok: false, error: "El mensaje es muy largo (máximo 4.096 letras)." };
  if (hayFoto && (!foto.type.startsWith("image/") || foto.size > MAX_FOTO)) return { ok: false, error: "La foto debe ser una imagen de menos de 4 MB." };

  const supabase = await createClient();
  const { data: conv } = await supabase
    .from("wa_conversaciones")
    .select("telefono, ultimo_entrante_at")
    .eq("id", conversacionId)
    .maybeSingle<{ telefono: string | null; ultimo_entrante_at: string | null }>();
  if (!conv) return { ok: false, error: "No se encontró el chat." };
  if (!conv.telefono) return { ok: false, error: "Este cliente usa nombre de usuario y no muestra su número. Respóndele desde WhatsApp Business en el celular." };
  if (!ventanaAbierta(conv.ultimo_entrante_at)) {
    return { ok: false, error: "Pasaron más de 24 horas desde el último mensaje del cliente. Escríbele desde WhatsApp Business en el celular." };
  }

  const r = hayAudio
    ? await enviarAudio(conv.telefono, audio, responderA)
    : hayFoto
      ? await enviarFoto(conv.telefono, foto, texto || undefined, responderA)
      : await enviarTexto(conv.telefono, texto, responderA);
  if (!r.ok) return r;

  // Sin revalidar la página: el chat ya muestra el mensaje y Realtime avisa al resto.
  const { error } = await supabase.rpc("wa_registrar_mensaje", {
    p_telefono: conv.telefono,
    p_wamid: r.wamid,
    p_direccion: "saliente",
    p_enviado_at: new Date().toISOString(),
    p_tipo: hayAudio ? "audio" : hayFoto ? "image" : "text",
    p_texto: hayAudio ? "🎤 Audio" : hayFoto ? (texto ? `📷 Foto · ${texto}` : "📷 Foto") : texto,
    p_media_url: r.mediaId ? `${MEDIA_WA}${r.mediaId}` : null,
    p_responde_a: responderA,
    p_estado: "enviado",
    p_origen: "crm",
    p_enviado_por: usuario.id,
  });
  if (error) console.error("[whatsapp] enviado pero no guardado", mensajeDeErrorDb(error));
  return { ok: true, wamid: r.wamid };
}

// ---------------------------------------------------------------------
// Historial de antes de conectar el CRM (lo guarda Kapso)
// ---------------------------------------------------------------------
const MAX_MENSAJES_POR_CHAT = 500;

async function importarConversacion(
  supabase: Awaited<ReturnType<typeof createClient>>,
  conv: Record<string, unknown>,
): Promise<number> {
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

/** Trae el historial de un chat (se llama sola al abrir un chat por primera vez). */
export async function importarChat(conversacionId: string): Promise<{ ok: boolean; mensajes?: number; error?: string }> {
  await requireAdmin();
  if (!whatsappConfigurado()) return { ok: false, error: "WhatsApp no está conectado." };
  const supabase = await createClient();
  const { data: c } = await supabase
    .from("wa_conversaciones")
    .select("telefono, kapso_conversacion_id")
    .eq("id", conversacionId)
    .maybeSingle<{ telefono: string | null; kapso_conversacion_id: string | null }>();
  if (!c) return { ok: false, error: "No se encontró el chat." };
  try {
    let convKapso: Record<string, unknown> | null = null;
    if (c.telefono) {
      // Se verifica el número por si Kapso ignora el filtro.
      for (const filtro of [`+${c.telefono}`, c.telefono]) {
        const p = await conversacionesKapso(undefined, filtro);
        convKapso = p.data.find((x) => String(x.phone_number ?? "").replace(/\D/g, "") === c.telefono) ?? null;
        if (convKapso) break;
      }
    }
    if (!convKapso && c.kapso_conversacion_id) convKapso = { id: c.kapso_conversacion_id, phone_number: c.telefono };
    const n = convKapso ? await importarConversacion(supabase, convKapso) : 0;
    await supabase.from("wa_conversaciones").update({ historial_at: new Date().toISOString() }).eq("id", conversacionId);
    return { ok: true, mensajes: n };
  } catch (e) {
    if (e instanceof LimiteKapso) return { ok: false, error: "Kapso pidió una pausa. Vuelve a abrir el chat en un minuto." };
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo traer el historial." };
  }
}

export interface EstadoHistorial {
  error?: string;
  ok?: string;
  faltan?: boolean;
}

/** Trae todos los chats anteriores. Si son muchos, para a tiempo y se vuelve a tocar. */
export async function traerHistorial(): Promise<EstadoHistorial> {
  await requireAdmin();
  if (!whatsappConfigurado()) return { error: "WhatsApp aún no está conectado (faltan las llaves de Kapso en Vercel)." };
  const supabase = await createClient();
  const limite = Date.now() + 45_000;
  const { data: hechos } = await supabase.from("wa_conversaciones").select("kapso_conversacion_id").not("historial_at", "is", null);
  const yaTraidos = new Set((hechos ?? []).map((h) => h.kapso_conversacion_id as string | null).filter(Boolean));

  let chats = 0;
  let mensajes = 0;
  let despues: string | undefined;
  try {
    do {
      const p = await conversacionesKapso(despues);
      for (const conv of p.data) {
        if (Date.now() > limite) {
          revalidatePath("/whatsapp", "layout");
          return { ok: `Traje ${chats} chats (${mensajes} mensajes). Faltan más: toca otra vez para seguir.`, faltan: true };
        }
        if (typeof conv.id === "string" && yaTraidos.has(conv.id)) continue;
        mensajes += await importarConversacion(supabase, conv);
        chats++;
      }
      despues = p.despues ?? undefined;
    } while (despues);
  } catch (e) {
    revalidatePath("/whatsapp", "layout");
    if (e instanceof LimiteKapso) {
      return { ok: `Traje ${chats} chats (${mensajes} mensajes). Kapso pidió una pausa: espera un minuto y toca otra vez para seguir.`, faltan: true };
    }
    return { error: e instanceof Error ? e.message : "No se pudo traer el historial.", faltan: true };
  }
  revalidatePath("/whatsapp", "layout");
  return { ok: chats ? `Listo: traje ${chats} chats con ${mensajes} mensajes.` : "Ya tenías todos los chats al día." };
}

export async function marcarLeido(conversacionId: string): Promise<void> {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("wa_conversaciones").update({ no_leidos: 0 }).eq("id", conversacionId).gt("no_leidos", 0);
}

// ---------------------------------------------------------------------
// Enviar el PDF de una orden (o el recibo de un abono) desde el CRM
// ---------------------------------------------------------------------
export type ResultadoPdf = { ok: true; chatId: string | null } | { ok: false; error: string; usarCelular?: boolean };

export async function enviarPdfOrden(ordenId: string, pagoId: string | null, mensaje: string): Promise<ResultadoPdf> {
  const usuario = await requireAdmin();
  if (!whatsappConfigurado()) return { ok: false, error: "WhatsApp no está conectado.", usarCelular: true };
  const supabase = await createClient();

  const { data: orden } = await supabase
    .from("ordenes")
    .select("clientes(telefono_whatsapp)")
    .eq("id", ordenId)
    .maybeSingle<{ clientes: { telefono_whatsapp: string | null } | null }>();
  const telefono = orden?.clientes?.telefono_whatsapp?.replace(/\D/g, "") ?? "";
  if (!telefono) return { ok: false, error: "El cliente no tiene WhatsApp.", usarCelular: true };

  // Solo se puede escribir desde el CRM si el cliente escribió en las últimas 24 horas.
  const { data: conv } = await supabase
    .from("wa_conversaciones")
    .select("id, ultimo_entrante_at")
    .eq("telefono", telefono)
    .maybeSingle<{ id: string; ultimo_entrante_at: string | null }>();
  if (!ventanaAbierta(conv?.ultimo_entrante_at ?? null)) {
    return { ok: false, error: "El cliente no ha escrito en las últimas 24 horas.", usarCelular: true };
  }

  const h = await headers();
  const origen = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const pdf = await generarPdfOrden(ordenId, pagoId, origen);
  if ("error" in pdf) return { ok: false, error: pdf.error };

  const pie = mensaje.trim().slice(0, 1000);
  const r = await enviarDocumento(telefono, pdf.pdf, pdf.nombre, pie || undefined);
  if (!r.ok) return { ok: false, error: r.error, usarCelular: true };

  const { data: chatId, error } = await supabase.rpc("wa_registrar_mensaje", {
    p_telefono: telefono,
    p_wamid: r.wamid,
    p_direccion: "saliente",
    p_enviado_at: new Date().toISOString(),
    p_tipo: "document",
    p_texto: [`📄 ${pdf.nombre}`, pie].filter(Boolean).join(" · "),
    p_media_url: r.mediaId ? `${MEDIA_WA}${r.mediaId}` : null,
    p_estado: "enviado",
    p_origen: "crm",
    p_enviado_por: usuario.id,
  });
  if (error) console.error("[whatsapp] PDF enviado pero no guardado", mensajeDeErrorDb(error));
  return { ok: true, chatId: (chatId as string | null) ?? conv?.id ?? null };
}

// ---------------------------------------------------------------------
// Equipo: quién atiende el chat y etiquetas
// ---------------------------------------------------------------------
export async function asignarChat(conversacionId: string, perfilId: string | null): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("wa_conversaciones").update({ asignado_a: perfilId }).eq("id", conversacionId);
  if (error) return { error: mensajeDeErrorDb(error) };
  revalidatePath("/whatsapp", "layout");
  return {};
}

export async function ponerEtiquetas(conversacionId: string, etiquetas: string[]): Promise<{ error?: string }> {
  await requireAdmin();
  const limpias = [...new Set(etiquetas.map((e) => e.replace(/\s+/g, " ").trim().slice(0, 30)).filter(Boolean))].slice(0, 10);
  const supabase = await createClient();
  const { error } = await supabase.from("wa_conversaciones").update({ etiquetas: limpias }).eq("id", conversacionId);
  if (error) return { error: mensajeDeErrorDb(error) };
  revalidatePath("/whatsapp", "layout");
  return {};
}
