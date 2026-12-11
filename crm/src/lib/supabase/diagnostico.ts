import "server-only";
import { limpiarLlave, limpiarUrlSupabase } from "./env";

export type ResultadoChequeo = { ok: boolean; titulo: string; detalle: string };

/**
 * Revisa la configuración de Supabase sin mostrar ninguna llave:
 * que existan las variables, que la URL responda y que la llave sea aceptada.
 */
export async function diagnosticarSupabase(): Promise<ResultadoChequeo[]> {
  const res: ResultadoChequeo[] = [];
  const crudaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const crudaKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const url = limpiarUrlSupabase(crudaUrl);
  const key = limpiarLlave(crudaKey);

  res.push(
    url
      ? { ok: true, titulo: "Variable NEXT_PUBLIC_SUPABASE_URL", detalle: `Configurada: ${url}` }
      : { ok: false, titulo: "Variable NEXT_PUBLIC_SUPABASE_URL", detalle: "No está configurada en Vercel." },
  );
  if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) && !url.startsWith("http://127.0.0.1") && !url.startsWith("http://localhost")) {
    res.push({
      ok: false,
      titulo: "Formato de la URL",
      detalle: "Debería verse así: https://abcdefghijkl.supabase.co (sin nada después de .co). Cópiala de Supabase > Project Settings > Data API.",
    });
  }

  if (!key) {
    res.push({ ok: false, titulo: "Variable NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", detalle: "No está configurada en Vercel." });
  } else if (key.startsWith("sb_secret_")) {
    res.push({
      ok: false,
      titulo: "Variable NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      detalle: "Pusiste la llave SECRETA. Reemplázala por la publishable (sb_publishable_...) y en Supabase genera una secreta nueva.",
    });
  } else {
    const tipo = key.startsWith("sb_publishable_") ? "publishable" : key.startsWith("eyJ") ? "anon (formato antiguo)" : "formato desconocido";
    res.push({ ok: tipo !== "formato desconocido", titulo: "Variable NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", detalle: `Configurada, tipo: ${tipo}.` });
  }
  if (crudaUrl && crudaUrl !== crudaUrl.trim()) {
    res.push({ ok: true, titulo: "Espacios en la URL", detalle: "Tenía espacios o saltos de línea; la app los ignora, pero conviene borrarlos en Vercel." });
  }

  if (!url || !key) return res;

  try {
    const r = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) {
      res.push({ ok: true, titulo: "Conexión con Supabase", detalle: "Supabase responde y acepta la llave." });
      const ajustes = (await r.json().catch(() => null)) as { external?: { email?: boolean } } | null;
      if (ajustes?.external?.email === false) {
        res.push({ ok: false, titulo: "Inicio con correo", detalle: "El proveedor Email está apagado en Supabase > Authentication > Sign In / Providers." });
      }
    } else if (r.status === 401 || r.status === 403) {
      res.push({
        ok: false,
        titulo: "Conexión con Supabase",
        detalle: "Supabase rechaza la llave. Copia de nuevo la publishable key del MISMO proyecto que la URL y vuelve a desplegar.",
      });
    } else if (r.status === 404) {
      res.push({ ok: false, titulo: "Conexión con Supabase", detalle: "La URL no es la del proyecto (404). Revisa que sea https://xxxx.supabase.co." });
    } else {
      res.push({ ok: false, titulo: "Conexión con Supabase", detalle: `Respuesta inesperada de Supabase (código ${r.status}). ¿El proyecto está pausado?` });
    }
  } catch {
    res.push({
      ok: false,
      titulo: "Conexión con Supabase",
      detalle: "No se pudo conectar. La URL tiene un error o el proyecto está pausado (Supabase pausa proyectos gratis sin uso).",
    });
  }
  return res;
}
