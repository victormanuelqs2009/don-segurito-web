"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { correoParaEntrar } from "@/lib/usuarios";

export interface EstadoLogin {
  error?: string;
  email?: string;
}

export async function iniciarSesion(_prev: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return { error: "Escribe tu usuario y tu contraseña.", email };
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch (e) {
    console.error("[login] Configuración de Supabase:", e);
    return { error: `Falta configurar la app. ${e instanceof Error ? e.message : ""} Revisa /estado.`, email };
  }
  const { error } = await supabase.auth.signInWithPassword({ email: correoParaEntrar(email), password });
  if (error) {
    // Queda en los registros de Vercel (Logs) para poder revisar la causa.
    console.error("[login] Error de Supabase:", { status: error.status, code: error.code, message: error.message });
    return { error: mensajeDeError(error), email };
  }
  redirect("/");
}

function mensajeDeError(error: { status?: number; code?: string; message?: string; name?: string }): string {
  if (error.code === "invalid_credentials") return "Usuario o contraseña incorrectos.";
  if (error.code === "email_not_confirmed") {
    return "Este correo aún no está confirmado. En Supabase > Authentication > Users, confírmalo o créalo con Auto Confirm.";
  }
  if (error.code === "user_banned") return "Este usuario está bloqueado en Supabase.";
  if (error.code === "over_request_rate_limit" || error.status === 429) {
    return "Demasiados intentos seguidos. Espera unos minutos y vuelve a intentar.";
  }
  if (!error.status || error.name === "AuthRetryableFetchError") {
    return "La app no logra conectarse con Supabase. Revisa la URL de Supabase en Vercel o si el proyecto está pausado. Abre /estado para ver el detalle.";
  }
  if (error.status === 401 || error.status === 403 || /api key/i.test(error.message ?? "")) {
    return "Supabase rechazó la llave configurada en Vercel. Abre /estado para ver el detalle.";
  }
  if (error.status === 404) {
    return "La URL de Supabase configurada en Vercel no es correcta. Abre /estado para ver el detalle.";
  }
  return `No se pudo iniciar sesión (código ${error.code ?? error.status}). Abre /estado para revisar la configuración.`;
}
