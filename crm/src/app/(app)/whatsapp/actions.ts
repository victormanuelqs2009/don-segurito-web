"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeErrorDb } from "@/lib/errores";
import { enviarFoto, enviarTexto, ventanaAbierta, whatsappConfigurado } from "@/lib/whatsapp";

export interface EstadoEnvio {
  error?: string;
  enviado?: number; // cambia en cada envío para limpiar el formulario
}

const MAX_FOTO = 4 * 1024 * 1024;

export async function enviarMensaje(conversacionId: string, _prev: EstadoEnvio, formData: FormData): Promise<EstadoEnvio> {
  const usuario = await requireAdmin();
  if (!whatsappConfigurado()) return { error: "WhatsApp aún no está conectado (faltan las llaves de Kapso en Vercel)." };

  const texto = String(formData.get("texto") ?? "").trim();
  const foto = formData.get("foto");
  const hayFoto = foto instanceof File && foto.size > 0;
  if (!texto && !hayFoto) return { error: "Escribe un mensaje o elige una foto." };
  if (texto.length > 4096) return { error: "El mensaje es muy largo (máximo 4.096 letras)." };
  if (hayFoto && (!foto.type.startsWith("image/") || foto.size > MAX_FOTO)) return { error: "La foto debe ser una imagen de menos de 4 MB." };

  const supabase = await createClient();
  const { data: conv } = await supabase
    .from("wa_conversaciones")
    .select("telefono, ultimo_entrante_at")
    .eq("id", conversacionId)
    .maybeSingle<{ telefono: string | null; ultimo_entrante_at: string | null }>();
  if (!conv) return { error: "No se encontró el chat." };
  if (!conv.telefono) return { error: "Este cliente usa nombre de usuario y no muestra su número. Respóndele desde WhatsApp Business en el celular." };
  if (!ventanaAbierta(conv.ultimo_entrante_at)) {
    return { error: "Pasaron más de 24 horas desde el último mensaje del cliente. Escríbele desde WhatsApp Business en el celular." };
  }

  const r = hayFoto ? await enviarFoto(conv.telefono, foto, texto || undefined) : await enviarTexto(conv.telefono, texto);
  if (!r.ok) return { error: r.error };

  const { error } = await supabase.rpc("wa_registrar_mensaje", {
    p_telefono: conv.telefono,
    p_wamid: r.wamid,
    p_direccion: "saliente",
    p_enviado_at: new Date().toISOString(),
    p_tipo: hayFoto ? "image" : "text",
    p_texto: hayFoto ? (texto ? `📷 Foto · ${texto}` : "📷 Foto") : texto,
    p_estado: "enviado",
    p_origen: "crm",
    p_enviado_por: usuario.id,
  });
  // El mensaje ya salió; si no se guardó, llegará igual por el webhook.
  if (error) console.error("[whatsapp] enviado pero no guardado", mensajeDeErrorDb(error));
  revalidatePath(`/whatsapp/${conversacionId}`);
  revalidatePath("/whatsapp");
  return { enviado: Date.now() };
}

export async function marcarLeido(conversacionId: string): Promise<void> {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("wa_conversaciones").update({ no_leidos: 0 }).eq("id", conversacionId).gt("no_leidos", 0);
  revalidatePath("/whatsapp");
}
