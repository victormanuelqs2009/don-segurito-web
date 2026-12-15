"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { comprimirImagen } from "@/lib/imagen";
import { empezarGrabacion, MAX_SEGUNDOS, type Grabacion } from "@/lib/grabadora";
import { diaBogota, enlaceWhatsApp, etapaInfo, formatoHora, formatoTelefono, hoyBogota, nombreDia } from "@/lib/formato";
import { TIPOS_AVISO, horasRestantes, ventanaAbierta } from "@/lib/whatsapp-formato";
import type { EstadoWa, WaMensaje } from "@/lib/tipos";
import { Icono } from "@/components/icono";
import { AvatarChat } from "../avatar-chat";
import { CrearOrden, FormularioOrden } from "./crear-orden";
import { PanelCliente, abiertaOrden, type OrdenCliente } from "./panel-cliente";
import { RespuestasRapidas } from "./respuestas-rapidas";
import { asignarChat, enviarMensaje, importarChat, marcarLeido, ponerEtiquetas, type RespuestaRapida } from "../actions";

type Props = {
  id: string;
  nombre: string;
  telefono: string | null;
  /** Foto que el equipo le puso (WhatsApp no da la de perfil). */
  foto: string | null;
  barrio: string | null;
  direccion: string | null;
  respuestas: RespuestaRapida[];
  usuario: string | null;
  /** Id de WhatsApp (BSUID) para escribirle a quien no muestra su número. */
  usuarioId: string | null;
  campana: string | null;
  anuncio: string | null;
  clienteId: string | null;
  nuevoLead: string;
  nuevaOrden: { textoCliente: string; barrio: string; direccion: string; tecnicos: { id: string; nombre: string }[] } | null;
  ordenes: OrdenCliente[];
  ultimoEntranteAt: string | null;
  noLeidos: number;
  mensajes: WaMensaje[];
  conectado: boolean;
  traerHistorial: boolean;
  asignadoA: string | null;
  etiquetas: string[];
  equipo: { id: string; nombre: string }[];
  sugeridas: string[];
};

/** Mensaje que se acaba de mandar y todavía no confirma la base de datos. */
type Pendiente = WaMensaje & { local: true; foto?: string; audio?: string };

const ICONO_ESTADO: Partial<Record<EstadoWa, string>> = { pendiente: "🕓", enviado: "✓", entregado: "✓✓", leido: "✓✓", fallido: "!" };

const TIPOS_FOTO = new Set(["image", "sticker"]);
const TIPOS_AUDIO = new Set(["audio", "voice"]);
const TIPOS_ARCHIVO = new Set(["video", "document"]);

/** Texto corto de un mensaje para mostrarlo citado. */
function resumen(m: WaMensaje): string {
  return (m.texto ?? "").replace(/\s+/g, " ").slice(0, 140) || "Mensaje";
}

function Cita({ m, nombre, onQuitar }: { m: WaMensaje; nombre: string; onQuitar?: () => void }) {
  const mio = m.direccion === "saliente";
  return (
    <div className={`flex items-start gap-2 rounded-md border-l-4 bg-black/5 px-2 py-1 text-[13px] ${mio ? "border-[#1fae53]" : "border-sky-500"}`}>
      <div className="min-w-0 flex-1">
        <p className={`text-xs font-bold ${mio ? "text-[#168a42]" : "text-sky-700"}`}>{mio ? "Tú" : nombre}</p>
        <p className="line-clamp-2 break-words text-gray-600">{resumen(m)}</p>
      </div>
      {onQuitar && (
        <button type="button" onClick={onQuitar} aria-label="No responder citando" className="-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-gray-500 hover:bg-black/10">
          ✕
        </button>
      )}
    </div>
  );
}

function Burbuja({
  m,
  foto,
  audio,
  citado,
  nombre,
  onResponder,
}: {
  m: WaMensaje;
  foto?: string;
  audio?: string;
  citado?: WaMensaje;
  nombre: string;
  onResponder?: () => void;
}) {
  const [sinArchivo, setSinArchivo] = useState(false);
  const sale = m.direccion === "saliente";
  const local = "local" in m;
  // Los archivos pasan por el CRM (/api/whatsapp/media), que los pide a Kapso.
  const ruta = local ? null : `/api/whatsapp/media/${m.id}`;
  const srcFoto = foto ?? (TIPOS_FOTO.has(m.tipo) && !sinArchivo ? ruta : null);
  const srcAudio = audio ?? (TIPOS_AUDIO.has(m.tipo) && !sinArchivo ? ruta : null);
  const archivo = TIPOS_ARCHIVO.has(m.tipo) && ruta;
  const texto = srcFoto
    ? (m.texto ?? "").replace(/^📷 Foto( · )?/, "").replace(/^\s*(image|sticker)s? attached\s*\([^)]*\)\s*(\[[^\]]*\])?\s*(URL:\s*\S+)?/i, "")
    : srcAudio
      ? (m.texto ?? "").replace(/^🎤 Audio( · )?/, "")
      : m.texto;
  const delCelular = sale && m.origen && /business|smb|echo|^app$/i.test(m.origen);
  return (
    <div className={`group flex items-center gap-1 ${sale ? "flex-row-reverse" : ""}`}>
      <div
        className={`relative max-w-[82%] rounded-lg px-2.5 pt-1.5 pb-1 text-[15px] leading-snug text-gray-900 shadow-[0_1px_0.5px_rgb(11_20_26/0.13)] sm:max-w-[65%] ${
          sale ? "rounded-tr-none bg-[#d9fdd3]" : "rounded-tl-none bg-white"
        } ${m.estado === "fallido" ? "ring-1 ring-rose-300" : ""} ${srcAudio ? "min-w-[260px]" : ""}`}
      >
        {citado && (
          <div className="-mx-1 mb-1">
            <Cita m={citado} nombre={nombre} />
          </div>
        )}
        {m.responde_a && !citado && <p className="mb-1 text-xs text-gray-500 italic">↩ Respondiendo un mensaje anterior</p>}
        {srcFoto && (
          <a href={srcFoto} target="_blank" rel="noopener noreferrer" className="-mx-1 mb-1 block overflow-hidden rounded-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={srcFoto}
              alt="Foto del chat"
              loading="lazy"
              onError={() => setSinArchivo(true)}
              className={`block max-h-80 max-w-full object-cover ${m.tipo === "sticker" ? "w-40 bg-transparent" : "w-64 sm:w-72"}`}
            />
          </a>
        )}
        {srcAudio && (
          <audio
            controls
            preload="none"
            src={srcAudio}
            onError={() => setSinArchivo(true)}
            className="mb-1 h-10 w-full min-w-0"
            aria-label="Nota de voz"
          />
        )}
        {archivo ? (
          <a href={archivo} target="_blank" rel="noopener noreferrer" className="font-semibold break-words text-marca underline">
            {m.texto || "Abrir archivo"}
          </a>
        ) : (
          texto && <span className="break-words whitespace-pre-wrap">{texto}</span>
        )}
        {sinArchivo && <span className="block text-xs text-gray-500">(WhatsApp ya no tiene este archivo; míralo en el celular)</span>}
        {/* Hora y checks, al estilo WhatsApp (a la derecha, sin ocupar otra línea si cabe) */}
        <span className="float-right mt-1.5 ml-2 flex translate-y-0.5 items-center gap-1 text-[11px] leading-none text-gray-500">
          {delCelular && <span title="Respondido desde el celular">📱</span>}
          {formatoHora(m.enviado_at)}
          {sale && (
            <span className={`${m.estado === "leido" ? "text-sky-500" : ""} ${m.estado === "fallido" ? "font-bold text-rose-600" : ""}`}>
              {ICONO_ESTADO[m.estado] ?? ""}
            </span>
          )}
        </span>
        {m.estado === "fallido" && m.error && <p className="clear-both pt-1 text-xs text-rose-700">No se entregó: {m.error}</p>}
      </div>
      {onResponder && (
        <button
          type="button"
          onClick={onResponder}
          aria-label="Responder citando"
          title="Responder"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/80 text-gray-500 opacity-0 shadow-sm transition group-hover:opacity-100 hover:text-gray-800 focus:opacity-100 [@media(hover:none)]:opacity-70"
        >
          <span aria-hidden className="text-base leading-none">↩</span>
        </button>
      )}
    </div>
  );
}

function SeparadorDia({ dia, hoy }: { dia: string; hoy: string }) {
  return (
    <p className="my-2 text-center">
      <span className="rounded-md bg-white/95 px-2.5 py-1 text-xs font-medium text-gray-600 shadow-[0_1px_0.5px_rgb(11_20_26/0.13)]">
        {dia === hoy ? "Hoy" : nombreDia(dia, "largo")}
      </span>
    </p>
  );
}

const AVISOS: Record<string, [string, string]> = {
  unsupported: ["Mensaje que WhatsApp no pasa al CRM", "Mensajes que WhatsApp no pasa al CRM"],
  errors: ["Mensaje que WhatsApp no pasa al CRM", "Mensajes que WhatsApp no pasa al CRM"],
  media_placeholder: ["Archivo que WhatsApp no pasó al CRM", "Archivos que WhatsApp no pasó al CRM"],
  revoke: ["Mensaje eliminado", "Mensajes eliminados"],
};

/** Aviso pequeño en el centro (no burbuja) para lo que WhatsApp no deja ver aquí. */
function Aviso({ m, n }: { m: WaMensaje; n: number }) {
  const [uno, varios] = AVISOS[m.tipo] ?? AVISOS.unsupported;
  const verCelular = m.tipo !== "revoke";
  return (
    <p className="my-1 text-center">
      <span
        title={verCelular ? "Pueden ser encuestas, fotos o videos de “ver una vez”, eventos o mensajes viejos que WhatsApp no sincronizó." : undefined}
        className="inline-block max-w-[90%] rounded-md bg-amber-50/95 px-2.5 py-1 text-xs text-amber-900 shadow-[0_1px_0.5px_rgb(11_20_26/0.13)]"
      >
        {n > 1 ? `${n} ${varios.toLowerCase()}` : uno}
        {verCelular && (n > 1 ? " · míralos en el celular" : " · míralo en el celular")} · {formatoHora(m.enviado_at)}
      </span>
    </p>
  );
}

export function Chat(p: Props) {
  const router = useRouter();
  const lista = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const texto = useRef<HTMLTextAreaElement>(null);
  const fotoInput = useRef<HTMLInputElement>(null);

  const [nuevos, setNuevos] = useState<WaMensaje[]>([]); // llegados por Realtime
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [ultimoEntrante, setUltimoEntrante] = useState(p.ultimoEntranteAt);
  const [foto, setFoto] = useState<{ nombre: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [trayendo, setTrayendo] = useState(p.traerHistorial);
  const [ahora, setAhora] = useState(() => Date.now());
  const [hayTexto, setHayTexto] = useState(false);
  const [respondiendo, setRespondiendo] = useState<WaMensaje | null>(null);
  const grabacion = useRef<Grabacion | null>(null);
  const [grabando, setGrabando] = useState<number | null>(null); // segundos
  const [preparando, setPreparando] = useState(false);
  const [info, setInfo] = useState(false);
  const [creandoOrden, setCreandoOrden] = useState(false);
  const [rapidas, setRapidas] = useState(false);

  // Lo del servidor + lo que llegó en vivo + lo que se está enviando, sin repetir.
  const mensajes = useMemo(() => {
    const porWamid = new Map<string, WaMensaje & { foto?: string; audio?: string }>();
    for (const m of p.mensajes) porWamid.set(m.wamid, m);
    for (const m of nuevos) porWamid.set(m.wamid, { ...porWamid.get(m.wamid), ...m });
    for (const m of pendientes) {
      const ya = porWamid.get(m.wamid);
      porWamid.set(m.wamid, ya ? { ...ya, foto: m.foto, audio: m.audio } : m);
    }
    return [...porWamid.values()].sort((a, b) => a.enviado_at.localeCompare(b.enviado_at));
  }, [p.mensajes, nuevos, pendientes]);

  const porWamid = useMemo(() => new Map(mensajes.map((m) => [m.wamid, m])), [mensajes]);

  // Mensajes en vivo de este chat.
  useEffect(() => {
    const supabase = createClient();
    const ch = supabase
      .channel(`wa-chat-${p.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wa_mensajes", filter: `conversacion_id=eq.${p.id}` },
        (cambio) => {
          const m = cambio.new as WaMensaje & { conversacion_id?: string };
          if (!m?.wamid) return;
          setNuevos((prev) => [...prev.filter((x) => x.wamid !== m.wamid), m]);
          if (cambio.eventType === "INSERT" && m.direccion === "entrante") {
            setUltimoEntrante(m.enviado_at);
            if (document.visibilityState === "visible") void marcarLeido(p.id);
          }
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [p.id]);

  // Al abrir: quitar "no leídos" y, la primera vez, traer el historial de Kapso.
  useEffect(() => {
    if (p.noLeidos > 0) void marcarLeido(p.id);
  }, [p.id, p.noLeidos]);
  useEffect(() => {
    if (!p.traerHistorial) return;
    let vivo = true;
    importarChat(p.id).then(() => {
      if (!vivo) return;
      setTrayendo(false);
      router.refresh();
    });
    return () => {
      vivo = false;
    };
  }, [p.id, p.traerHistorial, router]);

  // El aviso de las 24 h se revisa cada minuto.
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Bajar al último mensaje al abrir y cuando llega uno (si ya estabas abajo).
  const pegadoAbajo = useRef(true);
  useLayoutEffect(() => {
    const el = lista.current;
    if (el && pegadoAbajo.current) el.scrollTop = el.scrollHeight;
  }, [mensajes.length]);

  const abierta = ventanaAbierta(ultimoEntrante, ahora);
  const quedan = horasRestantes(ultimoEntrante, ahora);
  const puedeEscribir = p.conectado && Boolean(p.telefono || p.usuarioId) && abierta;

  async function enviar(e?: React.FormEvent, nota?: File) {
    e?.preventDefault();
    const cuerpo = nota ? "" : (texto.current?.value.trim() ?? "");
    const archivo = nota ? undefined : fotoInput.current?.files?.[0];
    if (!cuerpo && !archivo && !nota) return;
    setError(null);

    const tmp = `local-${Date.now()}`;
    const cita = respondiendo?.wamid.startsWith("local-") ? null : (respondiendo?.wamid ?? null);
    setRespondiendo(null);
    const vista = nota ? undefined : foto?.url;
    setPendientes((prev) => [
      ...prev,
      {
        local: true,
        id: tmp,
        wamid: tmp,
        direccion: "saliente",
        tipo: nota ? "audio" : archivo ? "image" : "text",
        texto: nota ? "🎤 Audio" : archivo ? (cuerpo ? `📷 Foto · ${cuerpo}` : "📷 Foto") : cuerpo,
        media_url: null,
        estado: "pendiente",
        error: null,
        origen: "crm",
        enviado_at: new Date().toISOString(),
        foto: vista,
        audio: nota ? URL.createObjectURL(nota) : undefined,
        responde_a: cita,
      },
    ]);
    // Se limpia al instante: escribir el siguiente no espera a WhatsApp.
    if (!nota) {
      if (texto.current) texto.current.value = "";
      if (fotoInput.current) fotoInput.current.value = "";
      setFoto(null);
      setHayTexto(false);
    }
    pegadoAbajo.current = true;
    texto.current?.focus();

    const datos = new FormData();
    datos.set("texto", cuerpo);
    if (archivo) datos.set("foto", await comprimirImagen(archivo));
    if (nota) datos.set("audio", nota);
    if (cita) datos.set("responder_a", cita);
    const r = await enviarMensaje(p.id, datos);
    setPendientes((prev) =>
      prev.map((m) =>
        m.id !== tmp ? m : r.ok ? { ...m, wamid: r.wamid, estado: "enviado" } : { ...m, estado: "fallido", error: r.error },
      ),
    );
    if (!r.ok) setError(r.error);
  }

  async function grabar() {
    setError(null);
    try {
      grabacion.current = await empezarGrabacion();
      setGrabando(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo grabar.");
    }
  }

  function cancelarGrabacion() {
    grabacion.current?.cancelar();
    grabacion.current = null;
    setGrabando(null);
  }

  async function enviarGrabacion() {
    const g = grabacion.current;
    if (!g) return;
    grabacion.current = null;
    setGrabando(null);
    setPreparando(true);
    try {
      const nota = await g.terminar();
      await enviar(undefined, nota);
    } catch {
      setError("No se pudo preparar la nota de voz. Intenta de nuevo.");
    } finally {
      setPreparando(false);
    }
  }

  // Reloj de la grabación (y corte a los 5 minutos).
  useEffect(() => {
    if (grabando === null) return;
    const t = setTimeout(() => {
      if (grabando + 1 >= MAX_SEGUNDOS) void enviarGrabacion();
      else setGrabando(grabando + 1);
    }, 1000);
    return () => clearTimeout(t);
  });

  // Si se sale del chat grabando, se suelta el micrófono.
  useEffect(() => () => grabacion.current?.cancelar(), []);

  const hoy = hoyBogota();
  const ordenesEnCurso = p.ordenes.filter(abiertaOrden).slice(0, 4);
  const subtitulo = [p.telefono ? formatoTelefono(p.telefono) : p.usuario ? `@${p.usuario}` : null, p.campana].filter(Boolean).join(" · ");

  return (
    <div className="chat-alto flex flex-col bg-[#efeae2]">
      {/* Encabezado */}
      <header className="flex min-h-16 shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-2 py-2 sm:px-4">
        <Link href="/whatsapp" aria-label="Volver a los chats" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-gray-600 hover:bg-gray-100 md:hidden">
          <Icono nombre="izquierda" className="h-6 w-6" grosor={2.2} />
        </Link>
        {/* Tocar la foto o el nombre abre la info del contacto, como en WhatsApp */}
        <button type="button" onClick={() => setInfo(true)} className="flex min-w-0 flex-1 items-center gap-2 rounded-xl py-0.5 pr-1 text-left hover:bg-gray-50" title="Ver info del contacto">
          <AvatarChat id={p.id} nombre={p.nombre} foto={p.foto} className="h-10 w-10 text-sm" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-bold text-gray-900">{p.nombre}</span>
            <span className="block truncate text-xs text-gray-500">{subtitulo || "Toca para ver la info del contacto"}</span>
          </span>
        </button>
        {p.nuevaOrden && <CrearOrden conversacionId={p.id} {...p.nuevaOrden} />}
        {p.clienteId ? (
          <Link href={`/clientes/${p.clienteId}`} aria-label="Ver contacto" title="Ver contacto" className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-full border border-gray-300 px-2 sm:px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <Icono nombre="clientes" className="h-4 w-4" />
            <span className="hidden sm:inline">Ver contacto</span>
          </Link>
        ) : p.nuevaOrden ? null : (
          <Link href={`/leads/nuevo?${p.nuevoLead}`} className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-acento px-3 text-sm font-bold text-white hover:bg-acento-oscuro">
            <Icono nombre="mas_circulo" className="h-4 w-4" grosor={2.4} /> Lead
          </Link>
        )}
        {p.telefono && (
          <a
            href={enlaceWhatsApp(p.telefono)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Abrir en WhatsApp del celular"
            title="Abrir en WhatsApp"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#1fae53] hover:bg-green-50"
          >
            <Icono nombre="telefono" className="h-5 w-5" />
          </a>
        )}
      </header>

      <PanelEquipo id={p.id} asignadoA={p.asignadoA} etiquetas={p.etiquetas} equipo={p.equipo} sugeridas={p.sugeridas} />

      {(p.ordenes.length > 0 || p.anuncio) && (
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-gray-200 bg-white/90 px-3 py-1.5 text-xs">
          {p.ordenes.length > 0 && (
            <button type="button" onClick={() => setInfo(true)} className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gray-300 bg-white px-2.5 py-1 font-semibold text-gray-700 hover:bg-gray-50">
              <Icono nombre="ordenes" className="h-3.5 w-3.5" />
              {p.ordenes.length === 1 ? "1 orden" : `${p.ordenes.length} órdenes`}
            </button>
          )}
          {ordenesEnCurso.map((o) => (
            <Link key={o.id} href={`/ordenes/${o.id}`} className={`shrink-0 rounded-full px-2.5 py-1 font-semibold hover:opacity-80 ${etapaInfo(o.etapa).color}`}>
              #{o.numero} · {etapaInfo(o.etapa).nombre}
            </Link>
          ))}
          {p.anuncio && <span className="shrink-0 rounded-full bg-marca-claro px-2.5 py-1 font-semibold text-marca">Anuncio: {p.anuncio}</span>}
        </div>
      )}

      {/* Mensajes */}
      <div
        ref={lista}
        onScroll={(e) => {
          const el = e.currentTarget;
          pegadoAbajo.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-[6%]"
      >
        {trayendo && (
          <p className="mx-auto mb-3 w-fit rounded-lg bg-white/90 px-3 py-1.5 text-xs font-medium text-gray-600 shadow-sm">
            Trayendo mensajes anteriores…
          </p>
        )}
        {mensajes.length === 0 && !trayendo && (
          <p className="mx-auto mt-10 w-fit rounded-lg bg-white/90 px-3 py-1.5 text-sm text-gray-600 shadow-sm">Aún no hay mensajes en este chat.</p>
        )}
        <ol className="space-y-1">
          {mensajes.map((m, i) => {
            const dia = diaBogota(m.enviado_at);
            const anterior = mensajes[i - 1];
            const separador = !anterior || diaBogota(anterior.enviado_at) !== dia;
            const mismoLado = anterior && !separador && anterior.direccion === m.direccion;
            // Ediciones sin texto (WhatsApp no manda el texto nuevo) no se muestran.
            if (m.tipo === "edit" && !m.texto) return null;
            // Lo que WhatsApp no entrega va como un aviso pequeño; varios seguidos se juntan en uno.
            if (TIPOS_AVISO.has(m.tipo)) {
              if (!separador && anterior && TIPOS_AVISO.has(anterior.tipo) && anterior.tipo === m.tipo) return null;
              let n = 1;
              while (mensajes[i + n] && mensajes[i + n].tipo === m.tipo && diaBogota(mensajes[i + n].enviado_at) === dia) n++;
              return (
                <li key={m.wamid} className="pt-1.5">
                  {separador && <SeparadorDia dia={dia} hoy={hoy} />}
                  <Aviso m={m} n={n} />
                </li>
              );
            }
            return (
              <li key={m.wamid} className={mismoLado ? "" : "pt-1.5"}>
                {separador && <SeparadorDia dia={dia} hoy={hoy} />}
                <Burbuja
                  m={m}
                  foto={(m as Pendiente).foto}
                  audio={(m as Pendiente).audio}
                  citado={m.responde_a ? porWamid.get(m.responde_a) : undefined}
                  nombre={p.nombre}
                  onResponder={
                    puedeEscribir && !m.wamid.startsWith("local-")
                      ? () => {
                          setRespondiendo(m);
                          texto.current?.focus();
                        }
                      : undefined
                  }
                />
              </li>
            );
          })}
        </ol>
      </div>

      {/* Escribir */}
      <div className="shrink-0 bg-[#f0f2f5] px-2 py-2 sm:px-4">
        {error && (
          <p role="alert" className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
            {error}
          </p>
        )}
        {!puedeEscribir ? (
          <p className="rounded-lg bg-white px-3 py-2.5 text-center text-sm text-gray-600">
            {!p.conectado
              ? "Para responder desde aquí falta conectar WhatsApp (llaves de Kapso en Vercel)."
              : !p.telefono && !p.usuarioId
                ? "Este chat no tiene número ni usuario de WhatsApp: respóndele desde WhatsApp Business en el celular."
                : ultimoEntrante
                  ? "Pasaron más de 24 horas desde su último mensaje: respóndele desde WhatsApp Business en el celular (sigue siendo gratis)."
                  : "Este cliente todavía no te ha escrito: escríbele desde WhatsApp Business en el celular."}
          </p>
        ) : (
          <form ref={form} onSubmit={enviar}>
            {quedan < 3 && (
              <p className="mb-1.5 px-1 text-xs font-medium text-amber-800">Quedan menos de {quedan + 1} h para responder desde aquí.</p>
            )}
            {respondiendo && (
              <div className="mb-2 rounded-lg bg-white p-1.5">
                <Cita m={respondiendo} nombre={p.nombre} onQuitar={() => setRespondiendo(null)} />
              </div>
            )}
            {rapidas && (
              <RespuestasRapidas
                iniciales={p.respuestas}
                nombre={p.nombre}
                onCerrar={() => setRapidas(false)}
                onElegir={(t) => {
                  if (texto.current) {
                    texto.current.value = t;
                    texto.current.focus();
                  }
                  setHayTexto(true);
                  setRapidas(false);
                }}
              />
            )}
            {foto && (
              <div className="mb-2 flex items-center gap-2 rounded-lg bg-white p-1.5 pr-3 text-sm text-gray-700">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={foto.url} alt="" className="h-12 w-12 rounded object-cover" />
                <span className="min-w-0 flex-1 truncate">{foto.nombre}</span>
                <button
                  type="button"
                  className="text-xs font-semibold text-rose-700"
                  onClick={() => {
                    if (fotoInput.current) fotoInput.current.value = "";
                    setFoto(null);
                  }}
                >
                  Quitar
                </button>
              </div>
            )}
            {grabando !== null || preparando ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={cancelarGrabacion}
                  disabled={preparando}
                  aria-label="Borrar nota de voz"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-gray-500 hover:bg-gray-200 disabled:opacity-40"
                >
                  <Icono nombre="basura" className="h-6 w-6" />
                </button>
                <div className="flex min-h-11 flex-1 items-center gap-2 rounded-3xl bg-white px-4 text-base text-gray-700">
                  {preparando ? (
                    "Preparando audio…"
                  ) : (
                    <>
                      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" aria-hidden />
                      Grabando {Math.floor((grabando ?? 0) / 60)}:{String((grabando ?? 0) % 60).padStart(2, "0")}
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void enviarGrabacion()}
                  disabled={preparando}
                  aria-label="Enviar nota de voz"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#1fae53] text-white hover:bg-[#189446] active:scale-95 disabled:opacity-60"
                >
                  <Icono nombre="enviar" className="h-5 w-5" grosor={2} />
                </button>
              </div>
            ) : (
              <div className="flex items-end gap-0.5 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => setRapidas(!rapidas)}
                  aria-pressed={rapidas}
                  aria-label="Respuestas rápidas"
                  title="Respuestas rápidas"
                  className={`grid h-11 w-10 shrink-0 place-items-center rounded-full text-xl hover:bg-gray-200 sm:w-11 ${rapidas ? "bg-gray-200" : ""}`}
                >
                  <span aria-hidden>⚡</span>
                </button>
                <label className="grid h-11 w-10 sm:w-11 shrink-0 cursor-pointer place-items-center rounded-full text-gray-500 hover:bg-gray-200" title="Enviar foto">
                  <Icono nombre="camara" className="h-6 w-6" />
                  <span className="sr-only">Enviar foto</span>
                  <input
                    ref={fotoInput}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      setFoto(f ? { nombre: f.name, url: URL.createObjectURL(f) } : null);
                    }}
                  />
                </label>
                <textarea
                  ref={texto}
                  rows={1}
                  placeholder={foto ? "Pie de foto (opcional)" : "Escribe un mensaje"}
                  aria-label="Mensaje"
                  maxLength={4096}
                  enterKeyHint="send"
                onInput={(e) => setHayTexto(e.currentTarget.value.trim() !== "")}
                  className="field-sizing-content max-h-36 min-h-11 flex-1 resize-none rounded-3xl bg-white px-4 py-2.5 text-base text-gray-900 outline-none placeholder:text-gray-500"
                  onKeyDown={(e) => {
                    // En computador: Enter envía y Shift+Enter hace salto de línea.
                    if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
                      e.preventDefault();
                      void enviar();
                    }
                  }}
                />
                {hayTexto || foto ? (
                  <button aria-label="Enviar" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#1fae53] text-white hover:bg-[#189446] active:scale-95">
                    <Icono nombre="enviar" className="h-5 w-5" grosor={2} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void grabar()}
                    aria-label="Grabar nota de voz"
                    title="Grabar nota de voz"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#1fae53] text-white hover:bg-[#189446] active:scale-95"
                  >
                    <Icono nombre="microfono" className="h-6 w-6" grosor={2} />
                  </button>
                )}
              </div>
            )}
          </form>
        )}
      </div>

      {info && (
        <PanelCliente
          id={p.id}
          nombre={p.nombre}
          foto={p.foto}
          telefono={p.telefono}
          usuario={p.usuario}
          barrio={p.barrio}
          direccion={p.direccion}
          campana={p.campana}
          anuncio={p.anuncio}
          clienteId={p.clienteId}
          nuevoLead={p.nuevoLead}
          ordenes={p.ordenes}
          onCrearOrden={p.nuevaOrden ? () => setCreandoOrden(true) : null}
          onCerrar={() => setInfo(false)}
        />
      )}
      {creandoOrden && p.nuevaOrden && <FormularioOrden conversacionId={p.id} {...p.nuevaOrden} onCerrar={() => setCreandoOrden(false)} />}
    </div>
  );
}

/** Quién atiende el chat y sus etiquetas (se guarda al instante). */
function PanelEquipo(p: { id: string; asignadoA: string | null; etiquetas: string[]; equipo: { id: string; nombre: string }[]; sugeridas: string[] }) {
  const [asignado, setAsignado] = useState(p.asignadoA ?? "");
  const [etiquetas, setEtiquetas] = useState(p.etiquetas);
  const [nueva, setNueva] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function guardarEtiquetas(lista: string[]) {
    const antes = etiquetas;
    setEtiquetas(lista);
    const r = await ponerEtiquetas(p.id, lista);
    if (r.error) {
      setEtiquetas(antes);
      setError(r.error);
    }
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-gray-200 bg-white px-3 py-1.5 text-xs">
      <label className="flex items-center gap-1 font-semibold text-gray-600">
        Atiende:
        <select
          value={asignado}
          onChange={async (e) => {
            const antes = asignado;
            setAsignado(e.target.value);
            const r = await asignarChat(p.id, e.target.value || null);
            if (r.error) {
              setAsignado(antes);
              setError(r.error);
            }
          }}
          className="min-h-8 rounded-full border border-gray-300 bg-white px-2 text-xs font-semibold text-gray-800"
        >
          <option value="">Nadie</option>
          {p.equipo.map((u) => (
            <option key={u.id} value={u.id}>
              {u.nombre}
            </option>
          ))}
        </select>
      </label>
      {etiquetas.map((e) => (
        <span key={e} className="inline-flex items-center gap-1 rounded-full bg-amber-100 py-0.5 pr-1 pl-2.5 font-semibold text-amber-900">
          {e}
          <button type="button" aria-label={`Quitar etiqueta ${e}`} onClick={() => void guardarEtiquetas(etiquetas.filter((x) => x !== e))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-amber-200">
            ✕
          </button>
        </span>
      ))}
      {etiquetas.length < 10 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const t = nueva.trim();
            setNueva("");
            if (t && !etiquetas.includes(t)) void guardarEtiquetas([...etiquetas, t]);
          }}
        >
          <input
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
            list={`etiquetas-${p.id}`}
            maxLength={30}
            placeholder="+ Etiqueta"
            aria-label="Agregar etiqueta"
            enterKeyHint="done"
            className="min-h-8 w-28 rounded-full border border-dashed border-gray-300 bg-white px-2.5 text-xs outline-none focus:border-marca"
          />
          <datalist id={`etiquetas-${p.id}`}>
            {p.sugeridas.filter((s) => !etiquetas.includes(s)).map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </form>
      )}
      {error && <span className="text-rose-700">{error}</span>}
    </div>
  );
}
