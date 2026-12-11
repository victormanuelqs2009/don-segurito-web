import { timingSafeEqual } from "node:crypto";
import { metaConfigurado, sincronizarMeta } from "@/lib/meta";
import { createServerOnlyClient } from "@/lib/supabase/servidor";

export const maxDuration = 60;

function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET?.trim();
  if (!secreto) return false;
  const recibido = Buffer.from(request.headers.get("authorization") ?? "");
  const esperado = Buffer.from(`Bearer ${secreto}`);
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}

/** Lo llama Vercel Cron una vez al día (ver vercel.json). */
export async function GET(request: Request) {
  if (!autorizado(request)) return Response.json({ ok: false, mensaje: "No autorizado" }, { status: 401 });
  if (!metaConfigurado()) return Response.json({ ok: false, mensaje: "Meta Ads no está configurado" }, { status: 200 });
  const supabase = createServerOnlyClient();
  if (!supabase) return Response.json({ ok: false, mensaje: "Falta SUPABASE_SECRET_KEY" }, { status: 500 });
  const r = await sincronizarMeta(supabase, "automatica");
  return Response.json(r, { status: r.ok ? 200 : 502 });
}
