import Link from "next/link";
import { enlaceWhatsApp, etapaInfo } from "@/lib/formato";
import type { Etapa } from "@/lib/tipos";

export const claseInput =
  "w-full rounded-xl border border-gray-300 bg-white px-3.5 py-3 text-base outline-none focus:border-marca focus:ring-2 focus:ring-marca/30 disabled:bg-gray-100";

export const claseBoton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-marca px-4 py-3 text-base font-semibold text-white shadow-sm active:bg-marca-oscuro disabled:opacity-60";

export const claseBotonSecundario =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-3 text-base font-semibold text-gray-700 active:bg-gray-50 disabled:opacity-60";

export function Etiqueta({ htmlFor, children, opcional }: { htmlFor: string; children: React.ReactNode; opcional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-gray-700">
      {children}
      {opcional && <span className="font-normal text-gray-400"> (opcional)</span>}
    </label>
  );
}

export function Tarjeta({ titulo, children, accion }: { titulo?: string; children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      {(titulo || accion) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {titulo && <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">{titulo}</h2>}
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

export function InsigniaEtapa({ etapa }: { etapa: Etapa }) {
  const info = etapaInfo(etapa);
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${info.color}`}>{info.nombre}</span>;
}

export function PuntoTecnico({ color }: { color: string }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />;
}

export function BotonWhatsApp({ telefono, mensaje, texto = "Abrir WhatsApp", grande }: { telefono: string; mensaje?: string; texto?: string; grande?: boolean }) {
  return (
    <a
      href={enlaceWhatsApp(telefono, mensaje)}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] font-semibold text-white shadow-sm active:opacity-90 ${grande ? "px-4 py-3 text-base" : "px-3 py-2 text-sm"}`}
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
    <Link href={href} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-marca">
      ‹ {texto}
    </Link>
  );
}

export function MensajeError({ error }: { error?: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
      {error}
    </p>
  );
}

export function MensajeOk({ texto }: { texto?: string | null }) {
  if (!texto) return null;
  return <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{texto}</p>;
}
