import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { NO_SOPORTADO, esIdWhatsApp } from "./whatsapp-formato";

/**
 * WhatsApp por medio de Kapso (socio oficial de Meta). El número sigue en la
 * app WhatsApp Business del celular (coexistencia) y además llega aquí.
 *
 * Variables (solo servidor):
 *   KAPSO_API_KEY          llave del proyecto de Kapso
 *   KAPSO_PHONE_NUMBER_ID  id del número conectado (lo muestra Kapso)
 *   KAPSO_WEBHOOK_SECRET   secreto del webhook (lo muestra Kapso al crearlo)
 */
const BASE = "https://api.kapso.ai/meta/whatsapp/v23.0";

function env(nombre: string): string {
  return (process.env[nombre] ?? "").trim();
}

export function whatsappConfigurado(): boolean {
  return Boolean(env("KAPSO_API_KEY") && env("KAPSO_PHONE_NUMBER_ID"));
}

export function webhookConfigurado(): boolean {
  return Boolean(env("KAPSO_WEBHOOK_SECRET"));
}

/** Kapso firma el cuerpo crudo con HMAC-SHA256 y manda el hex en X-Webhook-Signature. */
export function firmaValida(cuerpo: string, firma: string | null): boolean {
  const secreto = env("KAPSO_WEBHOOK_SECRET");
  if (!secreto || !firma || !/^[a-fA-F0-9]{64}$/.test(firma.trim())) return false;
  const esperado = createHmac("sha256", secreto).update(cuerpo, "utf8").digest();
  return timingSafeEqual(Buffer.from(firma.trim(), "hex"), esperado);
}

export { VENTANA_MS, ventanaAbierta, horasRestantes } from "./whatsapp-formato";

// ---------------------------------------------------------------------
// Enviar
// ---------------------------------------------------------------------
type RespuestaEnvio = { ok: true; wamid: string; mediaId?: string } | { ok: false; error: string };

function mensajeDeError(status: number, cuerpo: unknown): string {
  const e = (cuerpo as { error?: { code?: number; message?: string; error_data?: { details?: string } } })?.error;
  if (e?.code === 131062) {
    return "WhatsApp todavía no deja escribirle desde aquí a este cliente (usa nombre de usuario). Respóndele desde WhatsApp Business en el celular.";
  }
  if (e?.code === 131047 || /24 hours|re-engagement/i.test(e?.message ?? "")) {
    return "Pasaron más de 24 horas desde el último mensaje del cliente. Escríbele desde WhatsApp Business en el celular.";
  }
  if (status === 401 || status === 403) return "Kapso rechazó la llave (KAPSO_API_KEY). Revísala en Vercel.";
  const detalle = e?.error_data?.details || e?.message;
  return detalle ? `WhatsApp no aceptó el mensaje: ${detalle}` : `WhatsApp no aceptó el mensaje (error ${status}).`;
}

async function llamar(ruta: string, init: RequestInit): Promise<{ status: number; cuerpo: unknown }> {
  const r = await fetch(`${BASE}/${env("KAPSO_PHONE_NUMBER_ID")}/${ruta}`, {
    ...init,
    headers: { "X-API-Key": env("KAPSO_API_KEY"), ...(init.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const cuerpo = await r.json().catch(() => null);
  return { status: r.status, cuerpo };
}

/**
 * A quién se escribe: el número o, si el cliente usa nombre de usuario y no
 * muestra su número, su id de WhatsApp (BSUID, p. ej. "CO.1739793537494796"),
 * que Meta recibe en `recipient` en vez de `to`.
 */
export type Destino = { telefono: string } | { usuarioId: string };

async function enviar(para: Destino, contenido: Record<string, unknown>): Promise<RespuestaEnvio> {
  const destino = "telefono" in para ? { to: para.telefono } : { recipient: para.usuarioId };
  try {
    const { status, cuerpo } = await llamar("messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...destino, ...contenido }),
    });
    const wamid = (cuerpo as { messages?: { id?: string }[] })?.messages?.[0]?.id;
    if (status >= 300 || !wamid) return { ok: false, error: mensajeDeError(status, cuerpo) };
    return { ok: true, wamid };
  } catch {
    return { ok: false, error: "No se pudo conectar con WhatsApp. Revisa tu internet e intenta de nuevo." };
  }
}

/** Responder citando: WhatsApp muestra el mensaje citado encima. */
const cita = (responderA?: string | null) => (responderA ? { context: { message_id: responderA } } : {});

export function enviarTexto(para: Destino, texto: string, responderA?: string | null): Promise<RespuestaEnvio> {
  return enviar(para, { type: "text", text: { body: texto, preview_url: true }, ...cita(responderA) });
}

async function subir(archivo: File, tipo: string, nombre: string): Promise<{ id: string } | { error: string }> {
  const datos = new FormData();
  datos.append("messaging_product", "whatsapp");
  datos.append("type", tipo);
  datos.append("file", new Blob([await archivo.arrayBuffer()], { type: tipo }), nombre);
  const { status, cuerpo } = await llamar("media", { method: "POST", body: datos });
  const id = (cuerpo as { id?: string })?.id;
  return status >= 300 || !id ? { error: mensajeDeError(status, cuerpo) } : { id };
}

export async function enviarFoto(para: Destino, foto: File, pie?: string, responderA?: string | null): Promise<RespuestaEnvio> {
  try {
    const s = await subir(foto, foto.type || "image/jpeg", foto.name || "foto.jpg");
    if ("error" in s) return { ok: false, error: s.error };
    const r = await enviar(para, { type: "image", image: { id: s.id, ...(pie ? { caption: pie } : {}) }, ...cita(responderA) });
    return r.ok ? { ...r, mediaId: s.id } : r;
  } catch {
    return { ok: false, error: "No se pudo subir la foto. Intenta de nuevo." };
  }
}

/** Un PDF (orden de servicio, recibo de abono) con su mensaje. */
export async function enviarDocumento(para: Destino, pdf: Uint8Array, nombre: string, pie?: string): Promise<RespuestaEnvio> {
  try {
    const s = await subir(new File([pdf as BlobPart], nombre, { type: "application/pdf" }), "application/pdf", nombre);
    if ("error" in s) return { ok: false, error: s.error };
    const r = await enviar(para, { type: "document", document: { id: s.id, filename: nombre, ...(pie ? { caption: pie } : {}) } });
    return r.ok ? { ...r, mediaId: s.id } : r;
  } catch {
    return { ok: false, error: "No se pudo subir el PDF. Intenta de nuevo." };
  }
}

/** Nota de voz: ogg/opus sale como nota de voz; mp3 como audio normal. */
export async function enviarAudio(para: Destino, audio: File, responderA?: string | null): Promise<RespuestaEnvio> {
  try {
    const ogg = audio.type.startsWith("audio/ogg");
    const s = await subir(audio, ogg ? "audio/ogg" : "audio/mpeg", ogg ? "nota.ogg" : "nota.mp3");
    if ("error" in s) return { ok: false, error: s.error };
    const r = await enviar(para, { type: "audio", audio: { id: s.id, ...(ogg ? { voice: true } : {}) }, ...cita(responderA) });
    return r.ok ? { ...r, mediaId: s.id } : r;
  } catch {
    return { ok: false, error: "No se pudo subir el audio. Intenta de nuevo." };
  }
}

// ---------------------------------------------------------------------
// Leer lo que manda el webhook de Kapso
// ---------------------------------------------------------------------
export interface MensajeWebhook {
  /** Puede faltar si el cliente usa nombre de usuario y oculta su número. */
  telefono: string | null;
  usuarioId: string | null;
  usuario: string | null;
  wamid: string;
  direccion: "entrante" | "saliente";
  enviadoAt: string;
  tipo: string;
  texto: string | null;
  mediaUrl: string | null;
  estado: string | null;
  error: string | null;
  origen: string | null;
  nombre: string | null;
  anuncioId: string | null;
  anuncioTitulo: string | null;
  kapsoConversacionId: string | null;
  /** wamid del mensaje que este cita (responder citando). */
  respondeA: string | null;
}

type Obj = Record<string, unknown>;
/** Si Kapso no guardó el archivo, se guarda el id de WhatsApp con este prefijo. */
export const MEDIA_WA = "wa-media:";
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

const ETIQUETAS: Record<string, string> = {
  image: "📷 Foto",
  video: "🎥 Video",
  audio: "🎤 Audio",
  voice: "🎤 Audio",
  document: "📄 Documento",
  sticker: "Sticker",
  location: "📍 Ubicación",
  contacts: "👤 Contacto",
  reaction: "Reacción",
  template: "Plantilla",
  unsupported: NO_SOPORTADO,
  errors: NO_SOPORTADO,
  media_placeholder: "📎 Archivo que WhatsApp no pasó al CRM",
  revoke: "🚫 Mensaje eliminado",
};

/** Texto para mostrar: el cuerpo, el pie de la foto o una etiqueta del tipo. */
function textoDe(m: Obj, tipo: string): string | null {
  // Lo que WhatsApp no entrega (encuestas, fotos de "ver una vez", eventos,
  // mensajes viejos que no se sincronizaron) llega sin contenido y Kapso
  // agrega "[Unsupported message - Error 131051]…": solo queda el aviso.
  if (tipo === "unsupported" || tipo === "errors") return NO_SOPORTADO;
  const t = str(obj(m.text).body);
  if (t) return t;
  if (tipo === "edit") {
    const e = obj(m.edit);
    const nuevo = str(obj(obj(e.message).text).body) ?? str(obj(e.text).body);
    return nuevo ? `✏️ Editado: ${nuevo}` : null;
  }
  const parte = obj(m[tipo]);
  const pie = str(parte.caption);
  const etiqueta = ETIQUETAS[tipo];
  if (tipo === "reaction") return str(parte.emoji) ? `Reaccionó ${parte.emoji}` : null;
  if (tipo === "location") return [etiqueta, str(parte.name) ?? str(parte.address)].filter(Boolean).join(": ");
  if (tipo === "document") return [etiqueta, str(parte.filename), pie].filter(Boolean).join(" · ");
  if (tipo === "interactive") {
    const i = obj(m.interactive);
    return str(obj(i.button_reply).title) ?? str(obj(i.list_reply).title) ?? "Respuesta";
  }
  if (tipo === "button") return str(obj(m.button).text);
  if (pie) return etiqueta ? `${etiqueta} · ${pie}` : pie;
  const k = obj(m.kapso);
  // Kapso describe los archivos como "Image attached (x.jpeg) [Size: …] URL: …": se quita esa parte.
  const resto = str(k.content)?.replace(DESCRIPCION_KAPSO, "").trim() || null;
  if (resto && etiqueta && etiqueta !== resto) return `${etiqueta} · ${resto}`;
  return resto ?? etiqueta ?? null;
}

const DESCRIPCION_KAPSO = /^\s*(image|video|audio|voice|document|sticker|file)s? attached\s*\([^)]*\)\s*(\[[^\]]*\])?\s*(URL:\s*\S+)?/i;

const ESTADOS: Record<string, string> = {
  received: "recibido",
  sent: "enviado",
  delivered: "entregado",
  read: "leido",
  failed: "fallido",
  pending: "pendiente",
};

function unMensaje(item: Obj, evento: string | null): MensajeWebhook | null {
  const m = obj(item.message);
  const conv = obj(item.conversation);
  const k = obj(m.kapso);
  const wamid = str(m.id);
  if (!wamid) return null;

  const dirKapso = str(k.direction);
  const direccion: "entrante" | "saliente" =
    dirKapso === "inbound" ||
    (!dirKapso && (evento === "whatsapp.message.received" || (evento === null && Boolean(str(m.from)) && !str(m.to))))
      ? "entrante"
      : "saliente";
  const telefono = str(conv.phone_number) ?? (direccion === "entrante" ? str(m.from) : str(m.to));
  const usuarioId =
    str(conv.business_scoped_user_id) ?? (direccion === "entrante" ? str(m.from_user_id) : str(m.to_user_id));
  // En los mensajes que salen (también los que se responden desde el
  // celular) el "username" es el del propio negocio: nunca se usa ese.
  const usuario = direccion === "entrante" ? (str(m.username) ?? str(conv.username)) : null;
  if (!telefono && !usuarioId) return null;

  const tipo = str(m.type) ?? "text";
  const ts = Number(m.timestamp);
  const enviadoAt = Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000).toISOString() : new Date().toISOString();

  const estados = Array.isArray(k.statuses) ? (k.statuses as Obj[]) : [];
  const ultimo = estados[estados.length - 1];
  const estadoCrudo = (evento?.startsWith("whatsapp.message.") ? evento.slice("whatsapp.message.".length) : null) ?? str(k.status);
  const estado = estadoCrudo ? (ESTADOS[estadoCrudo] ?? null) : null;
  const errores = Array.isArray(ultimo?.errors) ? (ultimo.errors as Obj[]) : [];
  const error = errores.length ? (str(errores[0].message) ?? str(errores[0].title)) : null;

  const ref = obj(m.referral);
  const esAnuncio = str(ref.source_type) === "ad";

  return {
    telefono,
    usuarioId,
    usuario: usuario ? usuario.replace(/^@/, "") : null,
    wamid,
    direccion,
    enviadoAt,
    tipo,
    texto: textoDe(m, tipo),
    mediaUrl: str(k.media_url) ?? str(obj(k.media_data).url) ?? (str(obj(m[tipo]).id) ? `${MEDIA_WA}${str(obj(m[tipo]).id)}` : null),
    estado: direccion === "entrante" ? "recibido" : estado,
    error,
    origen: str(k.origin),
    nombre: [str(conv.contact_name), str(obj(conv.kapso).contact_name), str(k.contact_name)].find((n) => n && !esIdWhatsApp(n)) ?? null,
    anuncioId: esAnuncio ? str(ref.source_id) : null,
    anuncioTitulo: esAnuncio ? (str(ref.headline) ?? str(ref.body)) : null,
    kapsoConversacionId: str(conv.id),
    respondeA: str(obj(m.context).id),
  };
}

/** Acepta un evento suelto o un lote (`batch: true, data: [...]`). */
export function leerWebhook(cuerpo: unknown, evento: string | null): MensajeWebhook[] {
  const c = obj(cuerpo);
  const ev = evento ?? str(c.type) ?? str(c.event);
  const items = c.batch === true && Array.isArray(c.data) ? (c.data as unknown[]) : [c.data && !c.message ? c.data : c];
  return items.map((i) => unMensaje(obj(i), ev)).filter((m): m is MensajeWebhook => m !== null);
}

// ---------------------------------------------------------------------
// Historial guardado en Kapso (mensajes de antes de conectar el CRM)
// ---------------------------------------------------------------------
type Pagina = { data: Obj[]; despues: string | null };

/** Kapso limita cuántas consultas se hacen por minuto (error 429). */
export class LimiteKapso extends Error {}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function pagina(ruta: string, query: Record<string, string | undefined>): Promise<Pagina> {
  const qs = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1])));
  let { status, cuerpo } = await llamar(`${ruta}?${qs}`, { method: "GET" });
  // Si Kapso pide calma, se espera un poco y se reintenta (1, 2, 4 y 8 segundos).
  for (let espera = 1000; status === 429 && espera <= 8000; espera *= 2) {
    await esperar(espera);
    ({ status, cuerpo } = await llamar(`${ruta}?${qs}`, { method: "GET" }));
  }
  if (status === 429) throw new LimiteKapso("Kapso pidió una pausa por muchas consultas seguidas.");
  if (status >= 300) throw new Error(mensajeDeError(status, cuerpo));
  const c = obj(cuerpo);
  const data = Array.isArray(c.data) ? (c.data as Obj[]) : [];
  const despues = str(obj(obj(c.paging).cursors).after);
  return { data, despues: data.length ? despues : null };
}

export function conversacionesKapso(despues?: string, telefono?: string): Promise<Pagina> {
  return pagina("conversations", { limit: "100", after: despues, phone_number: telefono, fields: "kapso(*)" });
}

export function mensajesKapso(conversacionId: string, despues?: string): Promise<Pagina> {
  return pagina("messages", { conversation_id: conversacionId, limit: "100", after: despues, fields: "kapso(*)" });
}

/** Un mensaje del historial de Kapso, con el mismo formato que el webhook. */
export function mensajeDeHistorial(mensaje: Obj, conversacion: Obj): MensajeWebhook | null {
  return unMensaje({ message: mensaje, conversation: conversacion }, null);
}

/** Lo que espera wa_importar_historial() en la base de datos. */
export function paraImportar(m: MensajeWebhook) {
  return {
    telefono: m.telefono,
    wamid: m.wamid,
    direccion: m.direccion,
    enviado_at: m.enviadoAt,
    tipo: m.tipo,
    texto: m.texto,
    media_url: m.mediaUrl,
    estado: m.estado,
    error: m.error,
    origen: m.origen,
    nombre: m.nombre,
    usuario_id: m.usuarioId,
    usuario: m.usuario,
    kapso_conversacion_id: m.kapsoConversacionId,
    responde_a: m.respondeA,
  };
}

// ---------------------------------------------------------------------
// Archivos (audios, fotos): se pasan por el CRM para no exponer la llave
// ---------------------------------------------------------------------
/** Busca en Kapso un mensaje viejo (por su hora) para saber dónde está su archivo. */
export async function buscarMediaEnKapso(conversacionId: string, wamid: string, enviadoAt: string): Promise<string | null> {
  const t = new Date(enviadoAt).getTime();
  const p = await pagina("messages", {
    conversation_id: conversacionId,
    since: new Date(t - 120_000).toISOString(),
    until: new Date(t + 120_000).toISOString(),
    limit: "100",
    fields: "kapso(*)",
  });
  const m = p.data.find((x) => x.id === wamid);
  if (!m) return null;
  const k = obj(m.kapso);
  const tipo = str(m.type) ?? "";
  const id = str(obj(m[tipo]).id);
  return str(k.media_url) ?? str(obj(k.media_data).url) ?? (id ? `${MEDIA_WA}${id}` : null);
}

/** Descarga el archivo (de Kapso o de WhatsApp). */
export async function descargarMedia(ref: string): Promise<Response | null> {
  let url = ref;
  if (ref.startsWith(MEDIA_WA)) {
    const id = encodeURIComponent(ref.slice(MEDIA_WA.length));
    const r = await fetch(`${BASE}/${id}?phone_number_id=${encodeURIComponent(env("KAPSO_PHONE_NUMBER_ID"))}`, {
      headers: { "X-API-Key": env("KAPSO_API_KEY") },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) return null;
    const c = obj(await r.json().catch(() => null));
    const destino = str(c.download_url);
    if (!destino) return null;
    url = destino;
  } else if (!/^https:\/\//.test(ref)) {
    return null;
  }
  // La llave solo se manda a Kapso, nunca a otro sitio.
  const kapso = new URL(url).hostname.endsWith("kapso.ai");
  const r = await fetch(url, {
    headers: kapso && !url.includes("token=") ? { "X-API-Key": env("KAPSO_API_KEY") } : {},
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  return r.ok ? r : null;
}
