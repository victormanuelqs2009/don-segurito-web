import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { webhookConfigurado, whatsappConfigurado } from "@/lib/whatsapp";
import { Bandeja, type ChatLista } from "./bandeja";

// Traer el historial puede tardar un poco.
export const maxDuration = 60;

export default async function WhatsAppLayout({ children }: LayoutProps<"/whatsapp">) {
  const yo = await requireAdmin();
  const supabase = await createClient();
  const [{ data }, { data: equipo }] = await Promise.all([
    supabase
    .from("wa_conversaciones")
    .select("id, telefono, usuario, nombre, ultimo_texto, ultimo_at, no_leidos, cliente_id, asignado_a, etiquetas, clientes(nombre), campanas(nombre)")
    .order("ultimo_at", { ascending: false, nullsFirst: false })
    .limit(300)
    .returns<(Omit<ChatLista, "clienteNombre" | "campana"> & { clientes: { nombre: string } | null; campanas: { nombre: string } | null })[]>(),
    supabase.from("profiles").select("id, nombre").eq("rol", "admin"),
  ]);
  const nombres = Object.fromEntries((equipo ?? []).map((u) => [u.id as string, (u.nombre as string) || "?"]));

  const chats: ChatLista[] = (data ?? []).map(({ clientes, campanas, ...c }) => ({
    ...c,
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
