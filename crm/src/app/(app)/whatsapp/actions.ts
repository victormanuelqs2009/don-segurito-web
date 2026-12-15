"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { generarPdfOrden } from "@/lib/pdf/generar-orden";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { importarConversacion, sincronizarWhatsApp } from "@/lib/whatsapp-sincronizar";
import { mensajeDeErrorDb } from "@/lib/errores";
import { deInputFechaHora } from "@/lib/formato";
import type { TipoEquipo } from "@/lib/tipos";
import {
  LimiteKapso,
  MEDIA_WA,
  type Destino,
  conversacionesKapso,
  enviarAudio,
  enviarDocumento,
  enviarFoto,
  enviarTexto,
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
    .select("telefono, wa_usuario_id, ultimo_entrante_at")
    .eq("id", conversacionId)
    .maybeSingle<{ telefono: string | null; wa_usuario_id: string | null; ultimo_entrante_at: string | null }>();
  if (!conv) return { ok: false, error: "No se encontró el chat." };
  // Sin número visible (cliente con nombre de usuario) se le escribe por su id de WhatsApp.
  const para: Destino | null = conv.telefono
    ? { telefono: conv.telefono }
    : conv.wa_usuario_id
      ? { usuarioId: conv.wa_usuario_id }
      : null;
  if (!para) return { ok: false, error: "Este chat no tiene número ni usuario de WhatsApp. Respóndele desde el celular." };
  if (!ventanaAbierta(conv.ultimo_entrante_at)) {
    return { ok: false, error: "Pasaron más de 24 horas desde el último mensaje del cliente. Escríbele desde WhatsApp Business en el celular." };
  }

  const r = hayAudio
    ? await enviarAudio(para, audio, responderA)
    : hayFoto
      ? await enviarFoto(para, foto, texto || undefined, responderA)
      : await enviarTexto(para, texto, responderA);
  if (!r.ok) return r;

  // Sin revalidar la página: el chat ya muestra el mensaje y Realtime avisa al resto.
  const { error } = await supabase.rpc("wa_registrar_mensaje", {
    p_telefono: conv.telefono,
    p_usuario_id: conv.telefono ? null : conv.wa_usuario_id,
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
  pausa?: boolean;
  chats?: number;
}

/** Migra los chats que ya había en WhatsApp (botón de la bandeja; se llama varias veces hasta terminar). */
export async function traerHistorial(): Promise<EstadoHistorial> {
  await requireAdmin();
  if (!whatsappConfigurado()) return { error: "WhatsApp aún no está conectado (faltan las llaves de Kapso en Vercel)." };
  const supabase = await createClient();
  const r = await sincronizarWhatsApp(supabase, 40_000);
  if (r.chats) revalidatePath("/whatsapp", "layout");
  if (r.error) return { error: r.error, faltan: true, chats: r.chats };
  if (r.faltan) {
    return {
      ok: `Migré ${r.chats} chats (${r.mensajes} mensajes). Faltan más.`,
      faltan: true,
      pausa: r.pausa,
      chats: r.chats,
    };
  }
  return { ok: r.chats ? `Migré ${r.chats} chats con ${r.mensajes} mensajes.` : "Todo al día.", chats: r.chats };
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
  const r = await enviarDocumento({ telefono }, pdf.pdf, pdf.nombre, pie || undefined);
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

// ---------------------------------------------------------------------
// Crear la orden desde el chat (revisión agendada o reparación)
// ---------------------------------------------------------------------
export async function crearOrdenDesdeChat(
  conversacionId: string,
  datos: {
    tipo: "revision" | "reparacion";
    tipoEquipo: TipoEquipo;
    problema: string;
    fecha: string;
    tecnicoId: string;
    barrio: string;
    direccion: string;
  },
): Promise<{ ok: true; ordenId: string } | { ok: false; error: string }> {
  await requireAdmin();
  if (!["revision", "reparacion"].includes(datos.tipo)) return { ok: false, error: "Elige si es revisión o reparación." };
  const fecha = deInputFechaHora(datos.fecha);
  if (datos.tipo === "revision" && !fecha) return { ok: false, error: "Elige la fecha y hora de la revisión." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("crear_orden_desde_chat", {
    p_conv: conversacionId,
    p_tipo: datos.tipo,
    p_tipo_equipo: datos.tipoEquipo,
    p_problema: datos.problema.trim(),
    p_fecha: fecha,
    p_tecnico_id: datos.tecnicoId || null,
    p_barrio: datos.barrio.trim() || null,
    p_direccion: datos.direccion.trim() || null,
  });
  if (error || !data) return { ok: false, error: mensajeDeErrorDb(error) };
  revalidatePath("/", "layout");
  return { ok: true, ordenId: data as string };
}

// ---------------------------------------------------------------------
// Foto del contacto (WhatsApp no entrega la foto de perfil)
// ---------------------------------------------------------------------
const EXT_FOTO: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function ponerFotoChat(conversacionId: string, formData: FormData): Promise<{ error?: string }> {
  await requireAdmin();
  const foto = formData.get("foto");
  if (!(foto instanceof File) || foto.size === 0) return { error: "Elige una foto." };
  const ext = EXT_FOTO[foto.type];
  if (!ext || foto.size > 2 * 1024 * 1024) return { error: "La foto debe ser JPG, PNG o WebP de menos de 2 MB." };

  const supabase = await createClient();
  const { data: conv } = await supabase.from("wa_conversaciones").select("foto_path").eq("id", conversacionId).maybeSingle<{ foto_path: string | null }>();
  if (!conv) return { error: "No se encontró el chat." };

  const ruta = `${conversacionId}/${Date.now()}.${ext}`;
  const { error: errSubir } = await supabase.storage.from("wa-fotos").upload(ruta, foto, { contentType: foto.type, upsert: false });
  if (errSubir) return { error: "No se pudo subir la foto. Intenta de nuevo." };
  const { error } = await supabase.from("wa_conversaciones").update({ foto_path: ruta }).eq("id", conversacionId);
  if (error) {
    await supabase.storage.from("wa-fotos").remove([ruta]);
    return { error: mensajeDeErrorDb(error) };
  }
  if (conv.foto_path) await supabase.storage.from("wa-fotos").remove([conv.foto_path]);
  revalidatePath("/whatsapp", "layout");
  return {};
}

export async function quitarFotoChat(conversacionId: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: conv } = await supabase.from("wa_conversaciones").select("foto_path").eq("id", conversacionId).maybeSingle<{ foto_path: string | null }>();
  if (!conv?.foto_path) return {};
  const { error } = await supabase.from("wa_conversaciones").update({ foto_path: null }).eq("id", conversacionId);
  if (error) return { error: mensajeDeErrorDb(error) };
  await supabase.storage.from("wa-fotos").remove([conv.foto_path]);
  revalidatePath("/whatsapp", "layout");
  return {};
}

// ---------------------------------------------------------------------
// Respuestas rápidas (del equipo)
// ---------------------------------------------------------------------
export type RespuestaRapida = { id: string; titulo: string; texto: string };

export async function guardarRespuestaRapida(titulo: string, texto: string): Promise<{ ok: true; respuesta: RespuestaRapida } | { ok: false; error: string }> {
  await requireAdmin();
  const t = titulo.trim().slice(0, 40);
  const x = texto.trim();
  if (!t || !x) return { ok: false, error: "Escribe un nombre corto y el texto." };
  if (x.length > 1000) return { ok: false, error: "El texto es muy largo (máximo 1.000 letras)." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("wa_respuestas_rapidas").insert({ titulo: t, texto: x }).select("id, titulo, texto").single<RespuestaRapida>();
  if (error || !data) return { ok: false, error: mensajeDeErrorDb(error) };
  return { ok: true, respuesta: data };
}

export async function borrarRespuestaRapida(id: string): Promise<{ error?: string }> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("wa_respuestas_rapidas").delete().eq("id", id);
  return error ? { error: mensajeDeErrorDb(error) } : {};
}
