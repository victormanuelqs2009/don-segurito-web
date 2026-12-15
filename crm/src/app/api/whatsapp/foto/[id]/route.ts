import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Entrega la foto que el equipo le puso a un chat (bucket privado "wa-fotos"). */
export async function GET(_req: Request, ctx: RouteContext<"/api/whatsapp/foto/[id]">) {
  await requireAdmin();
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response(null, { status: 404 });

  const supabase = await createClient();
  const { data: conv } = await supabase.from("wa_conversaciones").select("foto_path").eq("id", id).maybeSingle<{ foto_path: string | null }>();
  if (!conv?.foto_path) return new Response(null, { status: 404 });

  const { data: archivo } = await supabase.storage.from("wa-fotos").download(conv.foto_path);
  if (!archivo) return new Response(null, { status: 404 });
  const tipo = /^image\/(jpeg|png|webp)$/.test(archivo.type) ? archivo.type : "image/jpeg";
  return new Response(archivo, {
    headers: {
      "Content-Type": tipo,
      // La URL cambia cuando se cambia la foto (?v=archivo), así que se puede guardar.
      "Cache-Control": "private, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
