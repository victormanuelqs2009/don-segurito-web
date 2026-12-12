import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "./env";

// /api/cron se protege con CRON_SECRET y el webhook de WhatsApp con la firma de Kapso (no usan sesión).
const RUTAS_PUBLICAS = ["/login", "/estado", "/api/cron", "/api/whatsapp/webhook"];

/**
 * Refresca la sesión de Supabase en cada petición y manda al login a quien
 * no haya iniciado sesión. (La seguridad real de los datos está en RLS.)
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const path = request.nextUrl.pathname;
  const esPublica = RUTAS_PUBLICAS.some((r) => path === r || path.startsWith(`${r}/`));

  let env: { url: string; key: string };
  try {
    env = supabaseEnv();
  } catch {
    // Sin configuración válida: mostrar la página de diagnóstico.
    if (esPublica) return response;
    const destino = request.nextUrl.clone();
    destino.pathname = "/estado";
    destino.search = "";
    return NextResponse.redirect(destino);
  }
  const { url, key } = env;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // No pongas código entre createServerClient y getClaims().
  const { data } = await supabase.auth.getClaims();
  const conSesion = Boolean(data?.claims?.sub);

  if (!conSesion && !esPublica) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.search = "";
    return NextResponse.redirect(destino);
  }
  if (conSesion && path === "/login") {
    const destino = request.nextUrl.clone();
    destino.pathname = "/";
    destino.search = "";
    return NextResponse.redirect(destino);
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
