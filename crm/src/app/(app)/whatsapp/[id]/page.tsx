import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { diaBogota, etapaInfo, formatoHora, formatoTelefono, hoyBogota, nombreDia } from "@/lib/formato";
import { horasRestantes, ventanaAbierta, whatsappConfigurado } from "@/lib/whatsapp";
import type { Etapa, WaConversacion, WaMensaje } from "@/lib/tipos";
import { Avatar, BotonWhatsApp, Volver } from "@/components/ui";
import { Icono } from "@/components/icono";
import { EnVivo } from "../en-vivo";
import { Escribir, MarcarLeido, BajarAlFinal } from "./chat";

export const metadata: Metadata = { title: "Chat de WhatsApp" };

type Conv = WaConversacion & {
  clientes: { id: string; nombre: string; ordenes: { id: string; numero: number; etapa: Etapa; created_at: string }[] } | null;
  campanas: { nombre: string } | null;
};

const ESTADO_ICONO: Record<string, string> = { pendiente: "🕓", enviado: "✓", entregado: "✓✓", leido: "✓✓", fallido: "⚠" };

function Burbuja({ m }: { m: WaMensaje }) {
  const sale = m.direccion === "saliente";
  const esFoto = m.tipo === "image" || m.tipo === "sticker";
  const texto = esFoto && m.media_url ? (m.texto ?? "").replace(/^📷 Foto( · )?/, "") : m.texto;
  return (
    <div className={`flex ${sale ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-3 py-2 text-[15px] shadow-[0_1px_1px_rgb(16_24_40/0.08)] sm:max-w-[70%] ${
          sale ? "rounded-br-md bg-[#d9fdd3] text-gray-900" : "rounded-bl-md bg-white text-gray-900"
        }`}
      >
        {esFoto && m.media_url && (
          <a href={m.media_url} target="_blank" rel="noopener noreferrer" className="-mx-1 -mt-0.5 mb-1 block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={m.media_url} alt="Foto del chat" loading="lazy" className="max-h-72 w-full rounded-xl object-cover" />
          </a>
        )}
        {!esFoto && m.media_url && (
          <a href={m.media_url} target="_blank" rel="noopener noreferrer" className="font-semibold text-marca underline">
            {m.texto || "Abrir archivo"}
          </a>
        )}
        {texto && !(!esFoto && m.media_url) && <p className="break-words whitespace-pre-wrap">{texto}</p>}
        <p className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${m.estado === "fallido" ? "text-rose-600" : "text-gray-500"}`}>
          {sale && m.origen && /business|smb|echo|^app$/i.test(m.origen) && <span title="Enviado desde el celular">📱</span>}
          {formatoHora(m.enviado_at)}
          {sale && <span className={m.estado === "leido" ? "text-sky-500" : ""}>{ESTADO_ICONO[m.estado] ?? ""}</span>}
        </p>
        {m.estado === "fallido" && m.error && <p className="text-xs text-rose-700">No se entregó: {m.error}</p>}
      </div>
    </div>
  );
}

export default async function ChatPage({ params }: PageProps<"/whatsapp/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: conv }, { data: ultimos }] = await Promise.all([
    supabase
      .from("wa_conversaciones")
      .select("*, clientes(id, nombre, ordenes(id, numero, etapa, created_at)), campanas(nombre)")
      .eq("id", id)
      .maybeSingle<Conv>(),
    supabase
      .from("wa_mensajes")
      .select("id, wamid, direccion, tipo, texto, media_url, estado, error, origen, enviado_at")
      .eq("conversacion_id", id)
      .order("enviado_at", { ascending: false })
      .limit(300)
      .returns<WaMensaje[]>(),
  ]);
  if (!conv) notFound();
  const mensajes = (ultimos ?? []).reverse();

  const nombre = conv.clientes?.nombre ?? conv.nombre ?? (conv.telefono ? formatoTelefono(conv.telefono) : `@${conv.usuario ?? "cliente"}`);
  const abierta = ventanaAbierta(conv.ultimo_entrante_at);
  const quedan = horasRestantes(conv.ultimo_entrante_at);
  const ordenes = [...(conv.clientes?.ordenes ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3);
  const nuevoLead = new URLSearchParams({
    nombre: conv.nombre ?? "",
    telefono: conv.telefono ?? "",
    ...(conv.campana_id ? { campana: conv.campana_id } : {}),
    ...(mensajes.find((m) => m.direccion === "entrante")?.texto ? { problema: mensajes.find((m) => m.direccion === "entrante")!.texto! } : {}),
  });

  // Separadores por día.
  const hoy = hoyBogota();
  const dias = mensajes.map((m) => diaBogota(m.enviado_at));

  return (
    <div className="mx-auto max-w-3xl">
      <EnVivo tabla="wa_mensajes" filtro={`conversacion_id=eq.${id}`} canal={`wa-chat-${id}`} />
      <MarcarLeido conversacionId={id} noLeidos={conv.no_leidos} />
      <Volver href="/whatsapp" texto="Chats" />

      <div className="tarjeta mb-3 flex flex-wrap items-center gap-3 p-3 sm:p-4">
        <Avatar nombre={nombre} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-extrabold text-gray-900">{nombre}</p>
          <p className="truncate text-sm text-gray-500">
            {conv.telefono ? formatoTelefono(conv.telefono) : "Número oculto"}
            {conv.usuario ? ` · @${conv.usuario}` : ""}
            {conv.campanas ? ` · ${conv.campanas.nombre}` : ""}
          </p>
          {conv.anuncio_titulo && <p className="truncate text-xs text-gray-500">Llegó por el anuncio: {conv.anuncio_titulo}</p>}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          {conv.clientes ? (
            <Link href={`/clientes/${conv.clientes.id}`} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50">
              <Icono nombre="clientes" className="h-4 w-4" /> Ver cliente
            </Link>
          ) : (
            <Link href={`/leads/nuevo?${nuevoLead}`} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-acento px-3 text-sm font-bold text-white hover:bg-acento-oscuro">
              <Icono nombre="mas_circulo" className="h-4 w-4" /> Crear lead
            </Link>
          )}
          {conv.telefono && <BotonWhatsApp telefono={conv.telefono} texto="Celular" />}
        </div>
        {ordenes.length > 0 && (
          <ul className="flex w-full flex-wrap gap-1.5">
            {ordenes.map((o) => {
              const e = etapaInfo(o.etapa);
              return (
                <li key={o.id}>
                  <Link href={`/ordenes/${o.id}`} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-200">
                    #{o.numero} · {e.nombre}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="rounded-2xl bg-[#efeae2] p-2 sm:p-4">
        {mensajes.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-600">Aún no hay mensajes en este chat.</p>
        ) : (
          <ol className="space-y-1.5">
            {mensajes.map((m, i) => {
              const dia = dias[i];
              const separador = i === 0 || dia !== dias[i - 1];
              return (
                <li key={m.id} className="list-none">
                  {separador && (
                    <p className="my-3 text-center">
                      <span className="rounded-lg bg-white/90 px-2.5 py-1 text-xs font-semibold text-gray-600 shadow-sm">
                        {dia === hoy ? "Hoy" : nombreDia(dia, "largo")}
                      </span>
                    </p>
                  )}
                  <Burbuja m={m} />
                </li>
              );
            })}
          </ol>
        )}
        <BajarAlFinal cantidad={mensajes.length} />
      </div>

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 mt-3 md:bottom-4">
        {abierta && conv.telefono ? (
          <>
            {quedan < 4 && (
              <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                Quedan menos de {quedan + 1} h para responder gratis desde aquí.
              </p>
            )}
            <Escribir conversacionId={id} deshabilitado={!whatsappConfigurado()} />
          </>
        ) : (
          <div className="rounded-2xl border border-gray-200 bg-white p-3 text-sm text-gray-700 shadow-sm">
            {!conv.telefono
              ? "Este cliente usa nombre de usuario y no muestra su número, así que desde aquí no se le puede responder. Respóndele desde WhatsApp Business en el celular."
              : conv.ultimo_entrante_at
              ? "Pasaron más de 24 horas desde el último mensaje del cliente, así que desde aquí ya no se puede responder. Escríbele desde WhatsApp Business en el celular (eso sigue siendo gratis)."
              : "Este cliente todavía no te ha escrito. Escríbele desde WhatsApp Business en el celular."}
          </div>
        )}
      </div>
    </div>
  );
}
