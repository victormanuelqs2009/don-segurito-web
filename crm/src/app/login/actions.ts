"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface EstadoLogin {
  error?: string;
  email?: string;
}

export async function iniciarSesion(_prev: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return { error: "Escribe tu correo y tu contraseña.", email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const msg =
      error.code === "invalid_credentials"
        ? "Correo o contraseña incorrectos."
        : error.code === "email_not_confirmed"
          ? "Este correo aún no está confirmado. Pide al administrador que lo confirme en Supabase."
          : "No se pudo iniciar sesión. Intenta de nuevo.";
    return { error: msg, email };
  }
  redirect("/");
}
