import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { webhookConfigurado, whatsappConfigurado } from "@/lib/whatsapp";
import { urlFotoChat } from "@/lib/whatsapp-formato";
import type { Etapa } from "@/lib/tipos";
import { Bandeja, type ChatLista } from "./bandeja";

// Traer el historial puede tardar un poco.
export const maxDuration = 60;

export default async function WhatsAppLayout({ children }: LayoutProps<"/whatsapp">) {
  const yo = await requireAdmin();
  const supabase = await createClient();
  const [{ data }, { data: equipo }] = await Promise.all([
    supabase
    .from("wa_conversaciones")
    .select("id, telefono, usuario, nombre, ultimo_texto, ultimo_at, no_leidos, cliente_id, asignado_a, etiquetas, foto_path, clientes(nombre, ordenes(etapa, created_at)), campanas(nombre)")
    .order("ultimo_at", { ascending: false, nullsFirst: false })
    .limit(300)
    .returns<(Omit<ChatLista, "clienteNombre" | "campana" | "foto" | "etapa"> & { foto_path: string | null; clientes: { nombre: string; ordenes: { etapa: Etapa; created_at: string }[] } | null; campanas: { nombre: string } | null })[]>(),
    supabase.from("profiles").select("id, nombre").eq("rol", "admin"),
  ]);
  const nombres = Object.fromEntries((equipo ?? []).map((u) => [u.id as string, (u.nombre as string) || "?"]));

  const chats: ChatLista[] = (data ?? []).map(({ clientes, campanas, foto_path, ...c }) => ({
    ...c,
    foto: urlFotoChat(c.id, foto_path),
    // Etapa de la orden más reciente (como las etiquetas de WhatsApp Business).
    etapa: [...(clientes?.ordenes ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.etapa ?? null,
    clienteNombre: clientes?.nombre ?? null,
    campana: campanas?.nombre ?? null,
    asignadoNombre: c.asignado_a ? (nombres[c.asignado_a] ?? null) : null,
  }));

  return (
    <Bandeja yo={yo.id} chats={chats} conectado={whatsappConfigurado() && webhookConfigurado()} puedeTraer={whatsappConfigurado()}>
      {children}
    </Bandeja>
  );
}
