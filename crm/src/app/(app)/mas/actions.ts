"use server";

import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export interface EstadoClave {
  error?: string;
  ok?: string;
}

/** Cada persona cambia su propia contraseña. */
export async function cambiarMiContrasena(_prev: EstadoClave, formData: FormData): Promise<EstadoClave> {
  await requireUsuario();
  const nueva = String(formData.get("contrasena") ?? "");
  const repetir = String(formData.get("repetir") ?? "");
  if (nueva.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  if (nueva !== repetir) return { error: "Las dos contraseñas no son iguales." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: nueva });
  if (error) {
    if (error.code === "same_password") return { error: "Esa ya es tu contraseña actual." };
    if (error.code === "weak_password") return { error: "Esa contraseña es muy débil. Usa una más larga." };
    return { error: "No se pudo cambiar la contraseña. Intenta de nuevo." };
  }
  return { ok: "Listo, tu contraseña quedó cambiada." };
}
