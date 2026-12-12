import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { whatsappConfigurado } from "@/lib/whatsapp";
import { sincronizarWhatsApp } from "@/lib/whatsapp-sincronizar";
import { createServerOnlyClient } from "@/lib/supabase/servidor";

export const maxDuration = 60;

function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET?.trim();
  if (!secreto) return false;
  const recibido = Buffer.from(request.headers.get("authorization") ?? "");
  const esperado = Buffer.from(`Bearer ${secreto}`);
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}

/** Lo llama Vercel Cron (ver vercel.json): sincroniza los chats aunque nadie tenga el CRM abierto. */
export async function GET(request: Request) {
  if (!autorizado(request)) return Response.json({ ok: false, mensaje: "No autorizado" }, { status: 401 });
  if (!whatsappConfigurado()) return Response.json({ ok: false, mensaje: "WhatsApp no está conectado" }, { status: 200 });
  const supabase = createServerOnlyClient();
  if (!supabase) return Response.json({ ok: false, mensaje: "Falta SUPABASE_SECRET_KEY" }, { status: 500 });
  const r = await sincronizarWhatsApp(supabase, 50_000);
  if (r.chats) revalidatePath("/whatsapp", "layout");
  return Response.json({ ok: !r.error, ...r }, { status: r.error ? 502 : 200 });
}
