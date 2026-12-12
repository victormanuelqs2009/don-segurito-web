"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Escucha los cambios de la bandeja en Supabase Realtime y recarga los datos
 * de la página (sin perder lo que estés escribiendo).
 */
export function EnVivo({ tabla, filtro, canal }: { tabla: "wa_conversaciones" | "wa_mensajes"; filtro?: string; canal: string }) {
  const router = useRouter();
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const refrescar = () => {
      if (espera.current) clearTimeout(espera.current);
      espera.current = setTimeout(() => router.refresh(), 300);
    };
    const ch = supabase
      .channel(canal)
      .on("postgres_changes", { event: "*", schema: "public", table: tabla, ...(filtro ? { filter: filtro } : {}) }, refrescar)
      .subscribe();
    // Al volver a la app (celular bloqueado, otra pestaña) se pone al día.
    const alVolver = () => document.visibilityState === "visible" && refrescar();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      if (espera.current) clearTimeout(espera.current);
      supabase.removeChannel(ch);
    };
  }, [router, tabla, filtro, canal]);

  return null;
}
