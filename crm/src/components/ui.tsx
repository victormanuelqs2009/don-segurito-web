import Link from "next/link";
import { enlaceWhatsApp, etapaInfo } from "@/lib/formato";
import type { Etapa, TipoEquipo } from "@/lib/tipos";
import { Icono } from "./icono";

// ---------------------------------------------------------------------------
// Clases base del sistema de diseño (botones y campos). Alto mínimo 44–48 px
// para tocar cómodo con el dedo.
// ---------------------------------------------------------------------------

export const claseInput =
  "block w-full min-h-12 rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-base text-gray-900 shadow-[0_1px_2px_rgb(16_24_40/0.04)] outline-none placeholder:text-gray-400 hover:border-gray-400 focus:border-marca focus:ring-4 focus:ring-marca/15 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500";

export const claseBoton =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-marca px-4 py-2.5 text-base font-semibold text-white shadow-[0_1px_2px_rgb(16_24_40/0.1),inset_0_1px_0_rgb(255_255_255/0.12)] hover:bg-marca-oscuro active:bg-marca-oscuro disabled:pointer-events-none disabled:opacity-60";

export const claseBotonAcento =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-acento px-4 py-2.5 text-base font-bold text-white shadow-[0_4px_12px_-2px_rgb(239_122_26/0.45)] hover:bg-acento-oscuro active:bg-acento-oscuro disabled:pointer-events-none disabled:opacity-60";

export const claseBotonSecundario =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-base font-semibold text-gray-700 shadow-[0_1px_2px_rgb(16_24_40/0.04)] hover:bg-gray-50 active:bg-gray-100 disabled:pointer-events-none disabled:opacity-60";

export function Etiqueta({ htmlFor, children, opcional }: { htmlFor: string; children: React.ReactNode; opcional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-gray-700">
      {children}
      {opcional && <span className="font-normal text-gray-500"> (opcional)</span>}
    </label>
  );
}

export function Tarjeta({ titulo, children, accion }: { titulo?: string; children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <section className="tarjeta p-4 sm:p-5">
      {(titulo || accion) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {titulo && <h2 className="text-[13px] font-bold uppercase tracking-wider text-gray-500">{titulo}</h2>}
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

/** Título de página con subtítulo y acción opcional a la derecha. */
export function EncabezadoPagina({ titulo, subtitulo, accion }: { titulo: string; subtitulo?: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3">
      <div className="min-w-0">
        {subtitulo && <p className="text-sm font-medium text-gray-500">{subtitulo}</p>}
        <h1 className="truncate text-2xl font-extrabold text-gray-900 md:text-[28px]">{titulo}</h1>
      </div>
      {accion}
    </div>
  );
}

/** Botón naranja "Nuevo lead" (versión compacta para encabezados). */
export function BotonNuevoLead({ compacto }: { compacto?: boolean }) {
  return (
    <Link
      href="/leads/nuevo"
      className={`${claseBotonAcento} pulsable shrink-0 ${compacto ? "min-h-11 px-3.5 text-sm" : "w-full py-3.5 text-lg"}`}
    >
      <Icono nombre="mas_circulo" className={compacto ? "h-4.5 w-4.5" : "h-6 w-6"} grosor={2.5} />
      Nuevo lead
    </Link>
  );
}

/** Buscador con lupa. Se usa dentro de un <form role="search">. */
export function CampoBuscar({ defaultValue, placeholder, className = "" }: { defaultValue?: string; placeholder: string; className?: string }) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <Icono nombre="buscar" className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-gray-400" />
      <input
        name="q"
        type="search"
        defaultValue={defaultValue}
        placeholder={placeholder}
        aria-label={placeholder}
        enterKeyHint="search"
        className={`${claseInput} pl-11`}
      />
    </div>
  );
}

export function InsigniaEtapa({ etapa }: { etapa: Etapa }) {
  const info = etapaInfo(etapa);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${info.color}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {info.nombre}
    </span>
  );
}

export function PuntoTecnico({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white" style={{ background: color }} />;
}

/** Ícono del equipo (lavadora / nevera / otro) en un cuadro de color. */
export function IconoEquipo({ tipo, className = "" }: { tipo: TipoEquipo; className?: string }) {
  const estilo =
    tipo === "lavadora" ? "bg-marca-claro text-marca" : tipo === "nevera" ? "bg-cyan-50 text-cyan-700" : "bg-acento-claro text-acento-oscuro";
  return (
    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${estilo} ${className}`}>
      <Icono nombre={tipo} className="h-6 w-6" grosor={1.6} />
    </span>
  );
}

export function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase() || "?";
}

/** Círculo con iniciales. */
export function Avatar({ nombre, className = "h-10 w-10 text-sm", color }: { nombre: string; className?: string; color?: string }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-bold ${color ? "text-white" : "bg-marca-claro text-marca"} ${className}`}
      style={color ? { background: color } : undefined}
    >
      {iniciales(nombre)}
    </span>
  );
}

/** Estado vacío con ícono y texto. */
export function Vacio({ texto, icono = "vacio", children }: { texto: string; icono?: string; children?: React.ReactNode }) {
  return (
    <div className="tarjeta flex flex-col items-center px-6 py-8 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-gray-100 text-gray-400">
        <Icono nombre={icono} className="h-6 w-6" />
      </span>
      <p className="text-sm text-gray-500">{texto}</p>
      {children}
    </div>
  );
}

export function BotonWhatsApp({ telefono, mensaje, texto = "Abrir WhatsApp", grande }: { telefono: string; mensaje?: string; texto?: string; grande?: boolean }) {
  return (
    <a
      href={enlaceWhatsApp(telefono, mensaje)}
      target="_blank"
      rel="noopener noreferrer"
      className={`pulsable inline-flex items-center justify-center gap-2 rounded-xl bg-[#1fae53] font-semibold text-white shadow-[0_4px_12px_-4px_rgb(31_174_83/0.6)] hover:bg-[#189446] ${grande ? "min-h-12 px-4 py-3 text-base" : "min-h-11 px-3.5 py-2 text-sm"}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.2.1-.1 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.4Z" />
      </svg>
      {texto}
    </a>
  );
}

export function Volver({ href, texto }: { href: string; texto: string }) {
  return (
    <Link href={href} className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 rounded-lg pr-2 text-sm font-semibold text-marca hover:text-marca-oscuro">
      <Icono nombre="izquierda" className="h-5 w-5" grosor={2.2} />
      {texto}
    </Link>
  );
}

export function MensajeError({ error }: { error?: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
      {error}
    </p>
  );
}

export function MensajeOk({ texto }: { texto?: string | null }) {
  if (!texto) return null;
  return (
    <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">
      {texto}
    </p>
  );
}
