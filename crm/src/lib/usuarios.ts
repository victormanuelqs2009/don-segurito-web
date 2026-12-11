/**
 * Entrar con "usuario" en vez de correo.
 * Por dentro Supabase necesita un correo, así que el usuario "raimon" se guarda
 * como raimon@usuarios.donsegurito.com. Ese correo no existe ni recibe mensajes:
 * solo sirve para iniciar sesión. Los correos reales (con @) siguen funcionando igual.
 */
export const DOMINIO_INTERNO = "usuarios.donsegurito.com";

/** Normaliza un usuario: minúsculas, sin tildes ni espacios. */
export function limpiarUsuario(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ".")
    .replace(/[^a-z0-9._-]/g, "");
}

/** Lo que la persona escribe al entrar (usuario o correo) → correo para Supabase. */
export function correoParaEntrar(texto: string): string {
  const t = texto.trim().toLowerCase();
  if (t.includes("@")) return t;
  return `${limpiarUsuario(t)}@${DOMINIO_INTERNO}`;
}

/** Cómo mostrar a alguien en la app: su usuario, o su correo real. */
export function nombreDeAcceso(email: string | null | undefined): string {
  if (!email) return "(sin usuario)";
  const sufijo = `@${DOMINIO_INTERNO}`;
  return email.endsWith(sufijo) ? email.slice(0, -sufijo.length) : email;
}
