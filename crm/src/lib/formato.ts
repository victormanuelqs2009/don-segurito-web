import type { Etapa, TipoEquipo } from "./tipos";

export const ZONA_HORARIA = "America/Bogota";

const cop = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/** 30000 -> "$ 30.000" */
export function formatoCOP(valor: number | null | undefined): string {
  return cop.format(Math.round(valor ?? 0));
}

export function formatoFechaHora(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: ZONA_HORARIA,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatoHora(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: ZONA_HORARIA,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Inicio y fin del día de hoy en Bogotá, como ISO (UTC). Colombia es UTC-5 todo el año. */
export function rangoDeHoyBogota(ahora = new Date()) {
  const fecha = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA }).format(ahora); // AAAA-MM-DD
  const inicio = new Date(`${fecha}T00:00:00-05:00`);
  const fin = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  return { fecha, inicio: inicio.toISOString(), fin: fin.toISOString() };
}

export function fechaLargaHoy(ahora = new Date()): string {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: ZONA_HORARIA,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(ahora);
}

export const ETAPAS: { valor: Etapa; nombre: string; color: string }[] = [
  { valor: "lead_nuevo", nombre: "Lead nuevo", color: "bg-slate-100 text-slate-700" },
  { valor: "revision_agendada", nombre: "Revisión agendada", color: "bg-sky-100 text-sky-800" },
  { valor: "revisado", nombre: "Revisado", color: "bg-indigo-100 text-indigo-800" },
  { valor: "cotizado", nombre: "Cotizado", color: "bg-violet-100 text-violet-800" },
  { valor: "reparacion_aprobada", nombre: "Reparación aprobada", color: "bg-amber-100 text-amber-800" },
  { valor: "terminado", nombre: "Terminado", color: "bg-orange-100 text-orange-800" },
  { valor: "cobrado", nombre: "Cobrado", color: "bg-emerald-100 text-emerald-800" },
  { valor: "perdido", nombre: "Perdido", color: "bg-rose-100 text-rose-800" },
];

export function etapaInfo(etapa: Etapa) {
  return ETAPAS.find((e) => e.valor === etapa) ?? ETAPAS[0];
}

export const EQUIPOS: Record<TipoEquipo, string> = {
  lavadora: "Lavadora",
  nevera: "Nevera",
  otro: "Otro",
};

/** Enlace wa.me con mensaje opcional. El teléfono va normalizado (57XXXXXXXXXX). */
export function enlaceWhatsApp(telefono: string, mensaje?: string): string {
  const digitos = telefono.replace(/\D/g, "");
  const numero = digitos.length === 10 && digitos.startsWith("3") ? `57${digitos}` : digitos;
  return `https://wa.me/${numero}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ""}`;
}
