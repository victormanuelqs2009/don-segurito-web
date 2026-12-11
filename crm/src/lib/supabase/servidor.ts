import "server-only";
import { createClient } from "@supabase/supabase-js";
import { limpiarLlave, limpiarUrlSupabase } from "./env";

/**
 * Cliente con la llave SECRETA, solo para tareas automáticas del servidor
 * (el cron diario de Meta Ads y crear usuarios o cambiar contraseñas desde Administración, siempre después de comprobar que quien pide es admin). Nunca se usa en páginas ni llega al navegador.
 */
export function createServerOnlyClient() {
  const url = limpiarUrlSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = limpiarLlave(process.env.SUPABASE_SECRET_KEY);
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
