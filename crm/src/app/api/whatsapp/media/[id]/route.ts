import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { buscarMediaEnKapso, descargarMedia, whatsappConfigurado } from "@/lib/whatsapp";

export const maxDuration = 30;

const PERMITIDOS = /^(audio|image|video)\//;

/**
 * Entrega el audio, la foto o el video de un mensaje. Pasa por el CRM para
 * que la llave de Kapso nunca llegue al navegador.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/whatsapp/media/[id]">) {
  await requireAdmin();
  const { id } = await ctx.params;
  if (!whatsappConfigurado() || !/^[0-9a-f-]{36}$/i.test(id)) return new Response(null, { status: 404 });

  const supabase = await createClient();
  const { data: m } = await supabase
    .from("wa_mensajes")
    .select("wamid, media_url, enviado_at, conversacion:wa_conversaciones(kapso_conversacion_id)")
    .eq("id", id)
    .maybeSingle<{ wamid: string; media_url: string | null; enviado_at: string; conversacion: { kapso_conversacion_id: string | null } | null }>();
  if (!m) return new Response(null, { status: 404 });

  try {
    let ref = m.media_url;
    const convKapso = m.conversacion?.kapso_conversacion_id;
    if (!ref && convKapso) ref = await buscarMediaEnKapso(convKapso, m.wamid, m.enviado_at);
    const r = ref ? await descargarMedia(ref) : null;
    if (!r?.body) return new Response(null, { status: 404 });
    const tipo = (r.headers.get("content-type") ?? "").split(";")[0].trim();
    return new Response(r.body, {
      headers: {
        "Content-Type": PERMITIDOS.test(tipo) ? tipo : "application/octet-stream",
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
