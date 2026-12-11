import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { hoyBogota, sumarMeses } from "./formato";
import { limpiarLlave } from "./supabase/env";

// ---------------------------------------------------------------------
// Gasto de Meta Ads (Marketing API, solo lectura con permiso ads_read).
//
// Variables (solo en el servidor, NUNCA con NEXT_PUBLIC_):
//   META_ACCESS_TOKEN   token del usuario del sistema del Business Manager
//   META_AD_ACCOUNT_ID  id de la cuenta publicitaria (con o sin "act_")
//   META_API_VERSION    opcional, por defecto v26.0
// ---------------------------------------------------------------------

const VERSION_POR_DEFECTO = "v26.0";

export interface FilaGastoMeta {
  campaign_id: string;
  campaign_name: string;
  adset_id: string;
  adset_name: string;
  ad_id: string;
  ad_name: string;
  fecha: string;
  valor: number;
}

export function metaConfig() {
  const token = limpiarLlave(process.env.META_ACCESS_TOKEN);
  const cuenta = limpiarLlave(process.env.META_AD_ACCOUNT_ID)?.replace(/^act_/i, "").replace(/\D/g, "");
  if (!token || !cuenta) return null;
  const version = limpiarLlave(process.env.META_API_VERSION) ?? VERSION_POR_DEFECTO;
  // META_GRAPH_URL solo se usa en pruebas locales (servidor falso de Meta).
  const base = (limpiarLlave(process.env.META_GRAPH_URL) ?? "https://graph.facebook.com").replace(/\/+$/, "");
  return { token, cuenta: `act_${cuenta}`, version, base };
}

export function metaConfigurado(): boolean {
  return metaConfig() !== null;
}

class ErrorMeta extends Error {}

type RespuestaMeta = {
  error?: { message?: string; code?: number; error_subcode?: number };
  data?: unknown[];
  paging?: { next?: string };
  currency?: string;
};

function explicarError(e: NonNullable<RespuestaMeta["error"]>): string {
  switch (e.code) {
    case 190:
      return "El token de Meta venció o no es válido. Crea uno nuevo y actualiza META_ACCESS_TOKEN en Vercel.";
    case 10:
    case 200:
    case 294:
      return "El token de Meta no tiene permiso para leer esa cuenta publicitaria (ads_read). Revisa que el usuario del sistema tenga la cuenta asignada.";
    case 100:
    case 803:
      return "Meta no encuentra esa cuenta publicitaria. Revisa META_AD_ACCOUNT_ID en Vercel.";
    case 4:
    case 17:
    case 613:
      return "Meta pidió esperar (demasiadas consultas). Intenta de nuevo en un rato.";
    default:
      return `Meta respondió con un error: ${e.message ?? "desconocido"}`;
  }
}

async function pedir(url: string): Promise<RespuestaMeta> {
  let res: Response;
  try {
    res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ErrorMeta("No se pudo conectar con Meta. Intenta de nuevo en un rato.");
  }
  const json = (await res.json().catch(() => ({}))) as RespuestaMeta;
  if (!res.ok || json.error) throw new ErrorMeta(explicarError(json.error ?? { message: `HTTP ${res.status}` }));
  return json;
}

/** Rango que se sincroniza: desde el 1 del mes pasado hasta hoy (Meta ajusta el gasto unos días después). */
export function rangoSincronizacion(hoy = hoyBogota()) {
  return { desde: `${sumarMeses(hoy.slice(0, 7), -1)}-01`, hasta: hoy };
}

/** Pide a Meta el gasto diario por anuncio (con su conjunto y campaña). */
export async function traerGastoMeta(desde: string, hasta: string): Promise<FilaGastoMeta[]> {
  const cfg = metaConfig();
  if (!cfg) throw new ErrorMeta("Meta Ads no está configurado (faltan META_ACCESS_TOKEN o META_AD_ACCOUNT_ID).");
  const raiz = `${cfg.base}/${cfg.version}/${cfg.cuenta}`;
  const token = encodeURIComponent(cfg.token);

  const cuenta = await pedir(`${raiz}?fields=currency&access_token=${token}`);
  if (cuenta.currency && cuenta.currency !== "COP") {
    throw new ErrorMeta(`La cuenta publicitaria está en ${cuenta.currency} y la app maneja pesos (COP). Cambia la moneda de la cuenta o avísanos.`);
  }

  const params = new URLSearchParams({
    level: "ad",
    fields: "campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend",
    time_increment: "1",
    time_range: JSON.stringify({ since: desde, until: hasta }),
    limit: "500",
  });
  let url: string | undefined = `${raiz}/insights?${params}&access_token=${token}`;
  const filas: FilaGastoMeta[] = [];
  for (let pagina = 0; url && pagina < 50; pagina++) {
    const r: RespuestaMeta = await pedir(url);
    type Dato = Partial<Record<"campaign_id" | "campaign_name" | "adset_id" | "adset_name" | "ad_id" | "ad_name" | "spend" | "date_start", string>>;
    for (const d of (r.data ?? []) as Dato[]) {
      if (!d.campaign_id || !d.date_start) continue;
      filas.push({
        campaign_id: d.campaign_id,
        campaign_name: d.campaign_name ?? "",
        adset_id: d.adset_id ?? d.campaign_id,
        adset_name: d.adset_name ?? d.campaign_name ?? "",
        ad_id: d.ad_id ?? d.adset_id ?? d.campaign_id,
        ad_name: d.ad_name ?? d.adset_name ?? d.campaign_name ?? "",
        fecha: d.date_start,
        valor: Math.round(Number(d.spend ?? 0)) || 0,
      });
    }
    url = r.paging?.next;
  }
  return filas;
}

export interface ResultadoSync {
  ok: boolean;
  mensaje: string;
}

/**
 * Trae el gasto de Meta y lo guarda. Con el cliente de un admin (botón) o con
 * el cliente del servidor (cron diario). Deja constancia en sincronizaciones_meta.
 */
export async function sincronizarMeta(supabase: SupabaseClient, origen: "manual" | "automatica"): Promise<ResultadoSync> {
  const { desde, hasta } = rangoSincronizacion();
  try {
    const filas = await traerGastoMeta(desde, hasta);
    const { data, error } = await supabase
      .rpc("registrar_gasto_meta", { p_filas: filas, p_desde: desde, p_hasta: hasta, p_origen: origen })
      .single<{ filas: number; campanas_nuevas: number }>();
    if (error) throw new ErrorMeta(`No se pudo guardar en la base de datos: ${error.message}`);
    return { ok: true, mensaje: `Listo: ${data?.filas ?? 0} registros de gasto por anuncio actualizados.` };
  } catch (e) {
    const mensaje = e instanceof ErrorMeta ? e.message : "Error inesperado al sincronizar con Meta.";
    await supabase.rpc("registrar_error_meta", { p_mensaje: mensaje, p_origen: origen });
    return { ok: false, mensaje };
  }
}
