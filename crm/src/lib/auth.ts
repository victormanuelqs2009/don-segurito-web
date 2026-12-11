import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Rol } from "./tipos";

export interface Usuario {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
  activo: boolean;
  tecnicoId: string | null;
}

/** Usuario actual con su perfil, o null si no hay sesión. Una vez por petición. */
export const getUsuario = cache(async (): Promise<Usuario | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const [{ data: perfil }, { data: tecnico }] = await Promise.all([
    supabase.from("profiles").select("nombre, rol, activo").eq("id", claims.sub).maybeSingle(),
    supabase.from("tecnicos").select("id").eq("profile_id", claims.sub).eq("activo", true).maybeSingle(),
  ]);

  return {
    id: claims.sub,
    email: (claims.email as string | undefined) ?? "",
    nombre: perfil?.nombre || (claims.email as string | undefined) || "Usuario",
    rol: (perfil?.rol as Rol | undefined) ?? "tecnico",
    activo: perfil?.activo ?? false,
    tecnicoId: tecnico?.id ?? null,
  };
});

export async function requireUsuario(): Promise<Usuario> {
  const usuario = await getUsuario();
  if (!usuario) redirect("/login");
  return usuario;
}

/** Para páginas solo de administradores (la base de datos también lo exige con RLS). */
export async function requireAdmin(): Promise<Usuario> {
  const usuario = await requireUsuario();
  if (usuario.rol !== "admin" || !usuario.activo) redirect("/");
  return usuario;
}
