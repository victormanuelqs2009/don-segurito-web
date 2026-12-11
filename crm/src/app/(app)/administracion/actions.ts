"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createServerOnlyClient } from "@/lib/supabase/servidor";
import { DOMINIO_INTERNO, limpiarUsuario } from "@/lib/usuarios";
import { mensajeDeErrorDb } from "@/lib/errores";
import type { Plataforma } from "@/lib/tipos";

export interface EstadoCampana {
  error?: string;
  ok?: string;
}

/** Crea (id vacío) o actualiza una campaña. */
export async function guardarCampana(id: string | null, _prev: EstadoCampana, formData: FormData): Promise<EstadoCampana> {
  await requireAdmin();
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) return { error: "Escribe el nombre de la campaña." };
  const datos = {
    nombre,
    plataforma: (String(formData.get("plataforma") ?? "meta") || "meta") as Plataforma,
    mensaje_whatsapp: String(formData.get("mensaje_whatsapp") ?? "").trim() || null,
    activa: formData.get("activa") === "on",
  };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("campanas").update(datos).eq("id", id)
    : await supabase.from("campanas").insert(datos);
  if (error) return { error: mensajeDeErrorDb(error) };
  revalidatePath("/administracion");
  return { ok: id ? "Campaña actualizada." : "Campaña creada." };
}

export interface EstadoAdmin {
  error?: string;
  ok?: string;
}

/** Crea (id vacío) o actualiza un técnico. */
export async function guardarTecnico(id: string | null, _prev: EstadoAdmin, formData: FormData): Promise<EstadoAdmin> {
  const yo = await requireAdmin();
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (!nombre) return { error: "Escribe el nombre del técnico." };
  const tipo = String(formData.get("tipo_comision") ?? "porcentaje_mano_obra");
  const valor = Number(String(formData.get("valor_comision") ?? "0").replace(/[^0-9]/g, "")) || 0;
  if (tipo === "porcentaje_mano_obra" && valor > 100) return { error: "El porcentaje no puede ser mayor a 100." };
  const profileId = String(formData.get("profile_id") ?? "") || null;
  if (profileId === yo.id) return { error: "No enlaces tu propio usuario de administrador como técnico." };

  const datos = {
    nombre,
    telefono: String(formData.get("telefono") ?? "").replace(/\D/g, "") || null,
    cedula: String(formData.get("cedula") ?? "").trim() || null,
    color: String(formData.get("color") ?? "#2563eb"),
    tipo_comision: tipo,
    valor_comision: valor,
    profile_id: profileId,
    activo: formData.get("activo") === "on",
  };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("tecnicos").update(datos).eq("id", id) : await supabase.from("tecnicos").insert(datos);
  if (error) {
    if (error.code === "23505") return { error: "Ese usuario ya está enlazado a otro técnico." };
    return { error: mensajeDeErrorDb(error) };
  }
  // El usuario enlazado queda con rol técnico y activo.
  if (profileId) await supabase.from("profiles").update({ rol: "tecnico", activo: true, nombre }).eq("id", profileId);
  revalidatePath("/administracion");
  return { ok: id ? "Técnico actualizado." : "Técnico creado." };
}

/** Cambia rol o estado de un usuario. */
export async function guardarUsuario(id: string, _prev: EstadoAdmin, formData: FormData): Promise<EstadoAdmin> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      nombre: String(formData.get("nombre") ?? "").trim() || undefined,
      rol: String(formData.get("rol") ?? "tecnico"),
      activo: formData.get("activo") === "on",
    })
    .eq("id", id);
  if (error) return { error: mensajeDeErrorDb(error) };
  revalidatePath("/administracion");
  return { ok: "Usuario actualizado." };
}

const MIN_CONTRASENA = 8;

/** Crea una persona nueva que entra con usuario y contraseña (sin correo). */
export async function crearPersona(_prev: EstadoAdmin, formData: FormData): Promise<EstadoAdmin> {
  await requireAdmin();
  const nombre = String(formData.get("nombre") ?? "").trim();
  const usuario = limpiarUsuario(String(formData.get("usuario") ?? ""));
  const contrasena = String(formData.get("contrasena") ?? "");
  const rol = String(formData.get("rol") ?? "tecnico") === "admin" ? "admin" : "tecnico";
  if (!nombre) return { error: "Escribe el nombre." };
  if (usuario.length < 3) return { error: "El usuario debe tener al menos 3 letras (sin espacios ni tildes)." };
  if (contrasena.length < MIN_CONTRASENA) return { error: `La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres.` };

  const tipo = String(formData.get("tipo_comision") ?? "porcentaje_mano_obra");
  const valor = Number(String(formData.get("valor_comision") ?? "0").replace(/[^0-9]/g, "")) || 0;
  if (rol === "tecnico" && tipo === "porcentaje_mano_obra" && valor > 100) return { error: "El porcentaje no puede ser mayor a 100." };

  const servidor = createServerOnlyClient();
  if (!servidor) return { error: "Falta la variable SUPABASE_SECRET_KEY en Vercel para poder crear usuarios." };

  const { data, error } = await servidor.auth.admin.createUser({
    email: `${usuario}@${DOMINIO_INTERNO}`,
    password: contrasena,
    email_confirm: true,
    user_metadata: { nombre },
  });
  if (error || !data.user) {
    if (error?.code === "email_exists" || /already/i.test(error?.message ?? "")) return { error: `El usuario "${usuario}" ya existe. Elige otro.` };
    if (error?.code === "weak_password") return { error: "Esa contraseña es muy débil. Usa una más larga." };
    console.error("[usuarios] No se pudo crear:", { code: error?.code, message: error?.message });
    return { error: "No se pudo crear el usuario. Intenta de nuevo." };
  }

  const supabase = await createClient();
  const { error: errPerfil } = await supabase.from("profiles").update({ nombre, rol, activo: true }).eq("id", data.user.id);
  if (errPerfil) return { error: mensajeDeErrorDb(errPerfil) };

  if (rol === "tecnico") {
    const { error: errTec } = await supabase.from("tecnicos").insert({
      nombre,
      telefono: String(formData.get("telefono") ?? "").replace(/\D/g, "") || null,
      color: String(formData.get("color") ?? "#16a34a"),
      tipo_comision: tipo,
      valor_comision: valor,
      profile_id: data.user.id,
      activo: true,
    });
    if (errTec) return { error: `El usuario se creó, pero no el técnico: ${mensajeDeErrorDb(errTec)}` };
  }
  revalidatePath("/administracion");
  return { ok: `Listo: ${nombre} entra con el usuario "${usuario}" y la contraseña que escribiste.` };
}

/** El admin le pone una contraseña nueva a otra persona (si la olvidó). */
export async function cambiarContrasenaDe(id: string, _prev: EstadoAdmin, formData: FormData): Promise<EstadoAdmin> {
  await requireAdmin();
  const contrasena = String(formData.get("contrasena") ?? "");
  if (contrasena.length < MIN_CONTRASENA) return { error: `La contraseña debe tener al menos ${MIN_CONTRASENA} caracteres.` };
  const servidor = createServerOnlyClient();
  if (!servidor) return { error: "Falta la variable SUPABASE_SECRET_KEY en Vercel." };
  const { error } = await servidor.auth.admin.updateUserById(id, { password: contrasena });
  if (error) {
    console.error("[usuarios] No se pudo cambiar la contraseña:", { code: error.code, message: error.message });
    return { error: error.code === "weak_password" ? "Esa contraseña es muy débil. Usa una más larga." : "No se pudo cambiar la contraseña." };
  }
  return { ok: "Contraseña cambiada. Ya puede entrar con la nueva." };
}

/** Datos del negocio que salen en la orden de servicio (cuenta para transferir, NIT, condiciones). */
export async function guardarNegocio(_prev: EstadoAdmin, formData: FormData): Promise<EstadoAdmin> {
  await requireAdmin();
  const txt = (k: string) => String(formData.get(k) ?? "").trim() || null;
  const supabase = await createClient();
  const { error } = await supabase
    .from("configuracion_negocio")
    .update({
      nit: txt("nit"),
      direccion: txt("direccion"),
      cuenta_banco: txt("cuenta_banco"),
      cuenta_tipo: txt("cuenta_tipo"),
      cuenta_numero: txt("cuenta_numero"),
      cuenta_titular: txt("cuenta_titular"),
      cuenta_documento: txt("cuenta_documento"),
      condiciones_orden: txt("condiciones_orden"),
    })
    .eq("id", 1);
  if (error) return { error: mensajeDeErrorDb(error) };
  revalidatePath("/administracion");
  return { ok: "Datos guardados." };
}
