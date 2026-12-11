/**
 * Lee y limpia las variables de Supabase. Corrige errores comunes al pegarlas
 * en Vercel: espacios o saltos de línea, comillas, "/" final o rutas como
 * "/rest/v1" que no van en la URL del proyecto.
 */
export function limpiarUrlSupabase(valor: string | undefined): string | undefined {
  if (!valor) return undefined;
  let url = valor.trim().replace(/^["']|["']$/g, "").trim();
  url = url.replace(/\/(rest|auth|storage)\/v1.*$/i, "").replace(/\/+$/, "");
  return url || undefined;
}

export function limpiarLlave(valor: string | undefined): string | undefined {
  if (!valor) return undefined;
  const llave = valor.trim().replace(/^["']|["']$/g, "").trim();
  return llave || undefined;
}

export function supabaseEnv() {
  const url = limpiarUrlSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key = limpiarLlave(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  if (!url || !key) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copia .env.example a .env.local y llénalo.",
    );
  }
  if (key.startsWith("sb_secret_")) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY tiene la llave SECRETA. Usa la llave publishable (sb_publishable_...) y cambia la secreta en Supabase.",
    );
  }
  return { url, key };
}
