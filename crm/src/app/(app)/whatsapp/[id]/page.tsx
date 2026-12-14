import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { etapaInfo } from "@/lib/formato";
import { whatsappConfigurado } from "@/lib/whatsapp";
import { esIdWhatsApp, nombreChat } from "@/lib/whatsapp-formato";
import type { Etapa, WaConversacion, WaMensaje } from "@/lib/tipos";
import { Chat } from "./chat";

export const metadata: Metadata = { title: "Chat de WhatsApp" };

/** Etiquetas que se ofrecen siempre (además de las que ya se usan). */
const ETIQUETAS_BASE = ["Cotización", "Seguimiento", "Garantía", "Urgente", "Agendado", "No interesado"];

type Conv = WaConversacion & {
  historial_at: string | null;
  wa_usuario_id: string | null;
  clientes: { id: string; nombre: string; barrio: string | null; direccion: string | null; ordenes: { id: string; numero: number; etapa: Etapa; created_at: string }[] } | null;
  campanas: { nombre: string } | null;
};

export default async function ChatPage({ params }: PageProps<"/whatsapp/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: conv }, { data: ultimos }, { data: equipo }, { data: usadas }, { data: tecnicos }] = await Promise.all([
    supabase
      .from("wa_conversaciones")
      .select("*, clientes(id, nombre, barrio, direccion, ordenes(id, numero, etapa, created_at)), campanas(nombre)")
      .eq("id", id)
      .maybeSingle<Conv>(),
    supabase
      .from("wa_mensajes")
      .select("id, wamid, direccion, tipo, texto, media_url, estado, error, origen, enviado_at, responde_a")
      .eq("conversacion_id", id)
      .order("enviado_at", { ascending: false })
      .limit(400)
      .returns<WaMensaje[]>(),
    supabase.from("profiles").select("id, nombre").eq("rol", "admin").eq("activo", true).order("nombre"),
    supabase.from("wa_conversaciones").select("etiquetas").neq("etiquetas", "{}").limit(500),
    supabase.from("tecnicos").select("id, nombre").eq("activo", true).order("nombre"),
  ]);
  if (!conv) notFound();

  const mensajes = (ultimos ?? []).reverse();
  const primerEntrante = mensajes.find((m) => m.direccion === "entrante")?.texto ?? "";
  const nuevoLead = new URLSearchParams({
    nombre: conv.nombre && /\p{L}/u.test(conv.nombre) && !esIdWhatsApp(conv.nombre) ? conv.nombre : "",
    telefono: conv.telefono ?? "",
    ...(conv.campana_id ? { campana: conv.campana_id } : {}),
    ...(primerEntrante ? { problema: primerEntrante } : {}),
  }).toString();

  const ordenes = [...(conv.clientes?.ordenes ?? [])]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 3)
    .map((o) => ({ id: o.id, texto: `#${o.numero} · ${etapaInfo(o.etapa).nombre}` }));

  return (
    <Chat
      key={id}
      id={id}
      nombre={nombreChat({ clienteNombre: conv.clientes?.nombre, nombre: conv.nombre, telefono: conv.telefono, usuario: conv.usuario })}
      telefono={conv.telefono}
      usuario={conv.usuario}
      usuarioId={conv.wa_usuario_id}
      campana={conv.campanas?.nombre ?? null}
      anuncio={conv.anuncio_titulo}
      clienteId={conv.clientes?.id ?? null}
      nuevoLead={nuevoLead}
      nuevaOrden={
        conv.telefono
          ? {
              textoCliente: primerEntrante,
              barrio: conv.clientes?.barrio ?? "",
              direccion: conv.clientes?.direccion ?? "",
              tecnicos: (tecnicos ?? []).map((t) => ({ id: t.id as string, nombre: t.nombre as string })),
            }
          : null
      }
      ordenes={ordenes}
      ultimoEntranteAt={conv.ultimo_entrante_at}
      noLeidos={conv.no_leidos}
      mensajes={mensajes}
      conectado={whatsappConfigurado()}
      traerHistorial={!conv.historial_at && whatsappConfigurado()}
      asignadoA={conv.asignado_a}
      etiquetas={conv.etiquetas ?? []}
      equipo={(equipo ?? []).map((u) => ({ id: u.id as string, nombre: (u.nombre as string) || "Sin nombre" }))}
      sugeridas={[...new Set([...ETIQUETAS_BASE, ...(usadas ?? []).flatMap((c) => (c.etiquetas as string[]) ?? [])])]}
    />
  );
}
