import { createServerOnlyClient } from "@/lib/supabase/servidor";
import { firmaValida, leerWebhook, webhookConfigurado } from "@/lib/whatsapp";

export const maxDuration = 30;

function normalizar(t: string) {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Kapso llama aquí cada vez que llega o sale un mensaje (también los que
 * respondes desde el celular) y cuando cambia su estado (entregado, leído).
 */
export async function POST(request: Request) {
  if (!webhookConfigurado()) return Response.json({ ok: false, mensaje: "Falta KAPSO_WEBHOOK_SECRET" }, { status: 503 });
  const cuerpo = await request.text();
  if (!firmaValida(cuerpo, request.headers.get("x-webhook-signature"))) {
    return Response.json({ ok: false, mensaje: "Firma inválida" }, { status: 401 });
  }
  const supabase = createServerOnlyClient();
  if (!supabase) return Response.json({ ok: false, mensaje: "Falta SUPABASE_SECRET_KEY" }, { status: 500 });

  let json: unknown;
  try {
    json = JSON.parse(cuerpo);
  } catch {
    return Response.json({ ok: false, mensaje: "JSON inválido" }, { status: 400 });
  }
  const mensajes = leerWebhook(json, request.headers.get("x-webhook-event"));

  // Campañas con mensaje prellenado, para reconocer de dónde llegó un chat nuevo.
  let campanas: { id: string; m: string }[] | null = null;
  async function campanaPorTexto(texto: string | null): Promise<string | null> {
    if (!texto) return null;
    if (!campanas) {
      const { data } = await supabase!.from("campanas").select("id, mensaje_whatsapp").eq("activa", true);
      campanas = (data ?? [])
        .map((c) => ({ id: c.id as string, m: normalizar((c.mensaje_whatsapp as string | null) ?? "") }))
        .filter((c) => c.m.length >= 8);
    }
    const t = normalizar(texto);
    let mejor: { id: string; m: string } | null = null;
    for (const c of campanas) if (t.includes(c.m) && (!mejor || c.m.length > mejor.m.length)) mejor = c;
    return mejor?.id ?? null;
  }

  let fallos = 0;
  for (const m of mensajes) {
    const { error } = await supabase.rpc("wa_registrar_mensaje", {
      p_telefono: m.telefono,
      p_wamid: m.wamid,
      p_direccion: m.direccion,
      p_enviado_at: m.enviadoAt,
      p_tipo: m.tipo,
      p_texto: m.texto,
      p_media_url: m.mediaUrl,
      p_estado: m.estado,
      p_error: m.error,
      p_origen: m.origen,
      p_nombre: m.nombre,
      p_anuncio_id: m.anuncioId,
      p_anuncio_titulo: m.anuncioTitulo,
      p_usuario_id: m.usuarioId,
      p_usuario: m.usuario,
      p_kapso_conversacion_id: m.kapsoConversacionId,
      p_responde_a: m.respondeA,
      p_campana_id: m.direccion === "entrante" ? await campanaPorTexto(m.texto) : null,
    });
    if (error) {
      fallos++;
      console.error("[whatsapp] no se pudo guardar", m.wamid, error.message);
    }
  }
  // Con fallos, Kapso reintenta (el wamid evita duplicados).
  return Response.json({ ok: fallos === 0, guardados: mensajes.length - fallos }, { status: fallos ? 500 : 200 });
}
