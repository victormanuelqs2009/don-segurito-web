import { hoyBogota, rangoMes, sumarDias, sumarMeses } from "./formato";

export type ClavePeriodo = "7d" | "30d" | "mes" | "mes-pasado" | "todo" | "rango";

export const PERIODOS: { clave: ClavePeriodo; nombre: string }[] = [
  { clave: "7d", nombre: "7 días" },
  { clave: "30d", nombre: "30 días" },
  { clave: "mes", nombre: "Este mes" },
  { clave: "mes-pasado", nombre: "Mes pasado" },
  { clave: "todo", nombre: "Todo" },
  { clave: "rango", nombre: "Fechas" },
];

export type Periodo = {
  clave: ClavePeriodo;
  desde: string;
  hasta: string;
  /** Periodo anterior del mismo largo, para comparar. Null en "Todo". */
  anterior: { desde: string; hasta: string } | null;
};

const esFecha = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function diasEntre(desde: string, hasta: string) {
  return Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 864e5) + 1;
}

function anteriorDe(desde: string, hasta: string) {
  const n = diasEntre(desde, hasta);
  return { desde: sumarDias(desde, -n), hasta: sumarDias(desde, -1) };
}

/** Lee el periodo de la URL (?p=7d|30d|mes|mes-pasado|todo|rango&desde&hasta). */
export function leerPeriodo(sp: Record<string, string | string[] | undefined>, primerDia: string | null, hoy = hoyBogota()): Periodo {
  const clave = (PERIODOS.some((p) => p.clave === sp.p) ? sp.p : "mes") as ClavePeriodo;
  switch (clave) {
    case "7d":
    case "30d": {
      const n = clave === "7d" ? 7 : 30;
      const desde = sumarDias(hoy, -(n - 1));
      return { clave, desde, hasta: hoy, anterior: anteriorDe(desde, hoy) };
    }
    case "mes-pasado": {
      const mes = sumarMeses(hoy.slice(0, 7), -1);
      const r = rangoMes(mes);
      return { clave, ...r, anterior: rangoMes(sumarMeses(mes, -1)) };
    }
    case "todo": {
      const desde = primerDia && primerDia < hoy ? primerDia : sumarDias(hoy, -29);
      // Máximo ~2 años para que la consulta siga siendo rápida
      return { clave, desde: diasEntre(desde, hoy) > 730 ? sumarDias(hoy, -729) : desde, hasta: hoy, anterior: null };
    }
    case "rango": {
      let desde = esFecha(sp.desde) ? sp.desde : sumarDias(hoy, -29);
      let hasta = esFecha(sp.hasta) ? sp.hasta : hoy;
      if (hasta < desde) [desde, hasta] = [hasta, desde];
      if (diasEntre(desde, hasta) > 730) desde = sumarDias(hasta, -729);
      return { clave, desde, hasta, anterior: anteriorDe(desde, hasta) };
    }
    default: {
      // Este mes: del 1 a hoy, comparado con los mismos días del mes pasado
      const desde = `${hoy.slice(0, 7)}-01`;
      const n = diasEntre(desde, hoy);
      const mesAnt = rangoMes(sumarMeses(hoy.slice(0, 7), -1));
      const hastaAnt = sumarDias(mesAnt.desde, n - 1);
      return { clave: "mes", desde, hasta: hoy, anterior: { desde: mesAnt.desde, hasta: hastaAnt < mesAnt.hasta ? hastaAnt : mesAnt.hasta } };
    }
  }
}

/** "1 – 11 de dic." o "28 de nov. – 11 de dic. de 2026" */
export function etiquetaRango(desde: string, hasta: string): string {
  const f = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", ...o }).format(new Date(`${d}T12:00:00Z`));
  if (desde === hasta) return f(desde, { day: "numeric", month: "short", year: "numeric" });
  const mismoAno = desde.slice(0, 4) === hasta.slice(0, 4);
  const mismoMes = desde.slice(0, 7) === hasta.slice(0, 7);
  const ini = mismoMes ? f(desde, { day: "numeric" }) : f(desde, { day: "numeric", month: "short", ...(mismoAno ? {} : { year: "numeric" }) });
  return `${ini} – ${f(hasta, { day: "numeric", month: "short", year: "numeric" })}`;
}
