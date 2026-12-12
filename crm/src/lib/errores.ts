/** Convierte un error de Supabase/Postgres en un mensaje para mostrar. */
export function mensajeDeErrorDb(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return "Ocurrió un error.";
  if (error.code === "23505") return "Ya existe un registro con esos datos (por ejemplo, el mismo teléfono).";
  if (error.code === "42501" && /row-level security/i.test(error.message ?? "")) return "No tienes permiso para hacer esto.";
  // Los mensajes de nuestras reglas (RAISE EXCEPTION) ya vienen en español.
  if (error.code === "42501" || error.code === "23514" || error.code === "22023" || error.code === "P0001") return error.message ?? "No permitido.";
  return `No se pudo guardar: ${error.message ?? "error desconocido"}`;
}
