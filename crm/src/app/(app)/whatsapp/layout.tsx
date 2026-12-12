import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { webhookConfigurado, whatsappConfigurado } from "@/lib/whatsapp";
import { Bandeja, type ChatLista } from "./bandeja";

// Traer el historial puede tardar un poco.
export const maxDuration = 60;

export default async function WhatsAppLayout({ children }: LayoutProps<"/whatsapp">) {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase
    .from("wa_conversaciones")
    .select("id, telefono, usuario, nombre, ultimo_texto, ultimo_at, no_leidos, cliente_id, clientes(nombre), campanas(nombre)")
    .order("ultimo_at", { ascending: false, nullsFirst: false })
    .limit(300)
    .returns<(Omit<ChatLista, "clienteNombre" | "campana"> & { clientes: { nombre: string } | null; campanas: { nombre: string } | null })[]>();

  const chats: ChatLista[] = (data ?? []).map(({ clientes, campanas, ...c }) => ({
    ...c,
    clienteNombre: clientes?.nombre ?? null,
    campana: campanas?.nombre ?? null,
  }));

  return (
    <Bandeja chats={chats} conectado={whatsappConfigurado() && webhookConfigurado()} puedeTraer={whatsappConfigurado()}>
      {children}
    </Bandeja>
  );
}
