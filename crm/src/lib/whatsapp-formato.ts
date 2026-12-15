// Ayudas de WhatsApp que sirven en el servidor y en el navegador.
import { formatoTelefono } from "./formato";

/** Las 24 horas que Meta deja responder libremente desde la API. */
export const VENTANA_MS = 24 * 60 * 60 * 1000;

export function ventanaAbierta(ultimoEntranteAt: string | null, ahora = Date.now()): boolean {
  if (!ultimoEntranteAt) return false;
  return ahora - new Date(ultimoEntranteAt).getTime() < VENTANA_MS;
}

/** Horas completas que le quedan a la ventana de 24 h (0 si ya cerró). */
export function horasRestantes(ultimoEntranteAt: string | null, ahora = Date.now()): number {
  if (!ultimoEntranteAt) return 0;
  return Math.max(0, Math.floor((new Date(ultimoEntranteAt).getTime() + VENTANA_MS - ahora) / 3600000));
}

/** Aviso para los mensajes que WhatsApp no entrega a la API. */
export const NO_SOPORTADO = "Mensaje que WhatsApp no pasa al CRM (míralo en el celular)";

/** Tipos que se muestran como aviso pequeño y no como burbuja. */
export const TIPOS_AVISO = new Set(["unsupported", "errors", "media_placeholder", "revoke"]);

/** Id de WhatsApp de quien usa nombre de usuario (BSUID), p. ej. "CO.1739793537494796". No es un nombre. */
export function esIdWhatsApp(t: string): boolean {
  return /^[A-Z]{2}\.[0-9A-Za-z]+$/.test(t.trim());
}

/** Nombre para mostrar: cliente del CRM, nombre de WhatsApp (si tiene letras), número o @usuario. */
export function nombreChat(c: { clienteNombre?: string | null; nombre: string | null; telefono: string | null; usuario: string | null }): string {
  if (c.clienteNombre) return c.clienteNombre;
  if (c.nombre && /\p{L}/u.test(c.nombre) && !esIdWhatsApp(c.nombre)) return c.nombre;
  if (c.telefono) return formatoTelefono(c.telefono);
  return c.usuario ? `@${c.usuario}` : "Contacto";
}

/** Ruta de la foto que el equipo le puso al chat (pasa por el CRM; el bucket es privado). */
export function urlFotoChat(id: string, fotoPath: string | null | undefined): string | null {
  return fotoPath ? `/api/whatsapp/foto/${id}?v=${encodeURIComponent(fotoPath.split("/").pop() ?? "")}` : null;
}
