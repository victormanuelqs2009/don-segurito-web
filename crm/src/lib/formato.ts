import type { Etapa, MetodoPago, Plataforma, TipoEquipo } from "./tipos";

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

/** "12 dic" en hora de Bogotá. */
export function formatoFechaCorta(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("es-CO", { timeZone: ZONA_HORARIA, day: "numeric", month: "short" }).format(new Date(iso)).replace(".", "");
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

export const METODOS_PAGO: { valor: MetodoPago; nombre: string }[] = [
  { valor: "efectivo", nombre: "Efectivo" },
  { valor: "nequi", nombre: "Nequi" },
  { valor: "daviplata", nombre: "Daviplata" },
  { valor: "transferencia", nombre: "Transferencia" },
  { valor: "otro", nombre: "Otro" },
];

/** Igual que public.metodo_requiere_comprobante en la base de datos. */
export function requiereComprobante(metodo: MetodoPago | null | undefined): boolean {
  return metodo === "transferencia" || metodo === "nequi" || metodo === "daviplata";
}

export const PLATAFORMAS: Record<Plataforma, string> = {
  meta: "Meta (Facebook/Instagram)",
  referido: "Referido",
  organico: "Orgánico",
  otro: "Otro",
};

/** Etapas a las que un técnico puede mover una orden (igual que en la base de datos). */
export const ETAPAS_TECNICO: Etapa[] = ["revisado", "cotizado", "reparacion_aprobada", "terminado"];

/** Siguiente etapa natural del flujo (sin contar perdido). */
export function siguienteEtapa(etapa: Etapa): Etapa | null {
  const flujo: Etapa[] = ["lead_nuevo", "revision_agendada", "revisado", "cotizado", "reparacion_aprobada", "terminado", "cobrado"];
  const i = flujo.indexOf(etapa);
  return i >= 0 && i < flujo.length - 1 ? flujo[i + 1] : null;
}

/** ISO -> valor para <input type="datetime-local"> en hora de Bogotá. */
export function aInputFechaHora(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() - 5 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 16);
}

/** Valor de <input type="datetime-local"> (hora de Bogotá) -> ISO. */
export function deInputFechaHora(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const d = new Date(`${valor}:00-05:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** "573001234567" -> "300 123 4567" */
export function formatoTelefono(tel: string): string {
  const d = tel.replace(/\D/g, "");
  const local = d.startsWith("57") && d.length === 12 ? d.slice(2) : d;
  return local.length === 10 ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : tel;
}

/** Convierte "30.000" o "$ 30,000" a 30000. Vacío -> 0. */
export function aPesos(valor: FormDataEntryValue | null): number {
  const n = Number(String(valor ?? "").replace(/[^0-9]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** Total que se cobrará: si hay mano de obra o repuestos, hubo reparación y la revisión no se cobra. */
export function totalAlCobrar(o: { total_cobrado: number; valor_revision_cobrado: number; valor_mano_obra: number; total_repuestos_cliente: number }) {
  const huboReparacion = o.valor_mano_obra > 0 || o.total_repuestos_cliente > 0;
  return huboReparacion ? o.total_cobrado - o.valor_revision_cobrado : o.total_cobrado;
}

// ---------- Fechas para la agenda (todas en hora de Bogotá, UTC-5) ----------

/** "AAAA-MM-DD" de hoy en Bogotá. */
export function hoyBogota(ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA }).format(ahora);
}

/** "AAAA-MM-DD" (Bogotá) de una fecha ISO. */
export function diaBogota(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_HORARIA }).format(new Date(iso));
}

export function sumarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lunes de la semana de ese día. */
export function lunesDe(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // lunes = 0
  return sumarDias(dia, -dow);
}

/** Inicio del día en Bogotá como ISO UTC. */
export function inicioDiaIso(dia: string): string {
  return new Date(`${dia}T00:00:00-05:00`).toISOString();
}

export function nombreDia(dia: string, formato: "corto" | "largo" = "corto"): string {
  const d = new Date(`${dia}T12:00:00-05:00`);
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: ZONA_HORARIA,
    weekday: formato === "corto" ? "short" : "long",
    day: "numeric",
    month: formato === "corto" ? undefined : "long",
  }).format(d);
}

/** Cambia el día de una fecha ISO conservando la hora (Bogotá). */
export function moverADia(iso: string, dia: string): string {
  const hora = aInputFechaHora(iso).slice(11, 16) || "09:00";
  return new Date(`${dia}T${hora}:00-05:00`).toISOString();
}

/** "AAAA-MM" -> { desde: "AAAA-MM-01", hasta: último día } */
export function rangoMes(mes: string): { desde: string; hasta: string } {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${mes}-01`, hasta: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

export function sumarMeses(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export function nombreMes(mes: string): string {
  const t = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes}-15T12:00:00Z`));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Porcentaje entero con signo de %, o "—" si no aplica. */
export function formatoPorcentaje(parte: number, total: number): string {
  if (!total) return "—";
  return `${Math.round((parte / total) * 100)}%`;
}
