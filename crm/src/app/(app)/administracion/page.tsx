import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PLATAFORMAS } from "@/lib/formato";
import type { Campana } from "@/lib/tipos";
import { Tarjeta } from "@/components/ui";
import { FormCampana } from "./formulario-campana";
import { FormNegocio, type DatosNegocio } from "./formulario-negocio";
import { nombreDeAcceso } from "@/lib/usuarios";
import { FormContrasenaDe, FormNuevaPersona, FormTecnico, FormUsuario, type TecnicoAdmin, type UsuarioAdmin } from "./formularios-equipo";

export const metadata: Metadata = { title: "Administración" };

export default async function AdministracionPage() {
  const yo = await requireAdmin();
  const supabase = await createClient();
  const [{ data: campanas }, { data: config }, { data: leads }, { data: tecnicos }, { data: usuarios }] = await Promise.all([
    supabase.from("campanas").select("id, nombre, plataforma, mensaje_whatsapp, activa").order("activa", { ascending: false }).order("nombre").returns<Campana[]>(),
    supabase
      .from("configuracion_negocio")
      .select("telefono_whatsapp, nit, direccion, cuenta_banco, cuenta_tipo, cuenta_numero, cuenta_titular, cuenta_documento, condiciones_orden")
      .eq("id", 1)
      .maybeSingle<DatosNegocio & { telefono_whatsapp: string }>(),
    supabase.from("ordenes").select("campana_id"),
    supabase
      .from("tecnicos")
      .select("id, nombre, telefono, cedula, color, tipo_comision, valor_comision, profile_id, activo")
      .order("activo", { ascending: false })
      .order("nombre")
      .returns<TecnicoAdmin[]>(),
    supabase.from("profiles").select("id, nombre, email, rol, activo").order("rol").order("nombre").returns<UsuarioAdmin[]>(),
  ]);
  const enlazados = new Set((tecnicos ?? []).map((t) => t.profile_id).filter(Boolean));
  const usuariosLibres = (u: string | null) => (usuarios ?? []).filter((x) => x.id !== yo.id && x.rol !== "admin" && (!enlazados.has(x.id) || x.id === u));
  const telefono = config?.telefono_whatsapp ?? "573226145318";
  const conteo = new Map<string, number>();
  for (const o of leads ?? []) if (o.campana_id) conteo.set(o.campana_id, (conteo.get(o.campana_id) ?? 0) + 1);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-extrabold text-gray-900">Administración</h1>

      <Tarjeta titulo="Datos del negocio y cuenta bancaria">
        {!config?.cuenta_numero && (
          <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Llena la cuenta para transferir: sale en la orden de servicio que se le envía al cliente.
          </p>
        )}
        <details open={!config?.cuenta_numero}>
          <summary className="cursor-pointer font-semibold text-marca">
            {config?.cuenta_numero ? `${config.cuenta_banco ?? "Cuenta"} · ${config.cuenta_numero}` : "Completar datos"}
          </summary>
          <div className="mt-3">
            <FormNegocio datos={config ?? null} />
          </div>
        </details>
      </Tarjeta>

      <Tarjeta titulo="Campañas">
        {campanas?.length ? (
          <ul className="mb-4 divide-y divide-gray-100">
            {campanas.map((c) => (
              <li key={c.id}>
                <details className="py-2.5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`truncate font-semibold ${c.activa ? "text-gray-900" : "text-gray-400"}`}>
                        {c.nombre} {!c.activa && <span className="text-xs font-normal">(inactiva)</span>}
                      </p>
                      <p className="truncate text-xs text-gray-500">
                        {PLATAFORMAS[c.plataforma]} · {conteo.get(c.id) ?? 0} órdenes
                      </p>
                    </div>
                    <span className="shrink-0 text-sm text-marca">Editar</span>
                  </summary>
                  <div className="mt-3">
                    <FormCampana campana={c} telefonoNegocio={telefono} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-4 text-sm text-gray-500">Aún no hay campañas.</p>
        )}
        <details className="rounded-xl border border-dashed border-gray-300 p-3">
          <summary className="cursor-pointer font-semibold text-marca">+ Nueva campaña</summary>
          <div className="mt-3">
            <FormCampana telefonoNegocio={telefono} />
          </div>
        </details>
      </Tarjeta>

      <Tarjeta titulo="Técnicos">
        <ul className="mb-4 divide-y divide-gray-100">
          {(tecnicos ?? []).map((t) => (
            <li key={t.id}>
              <details className="py-2.5">
                <summary className="flex cursor-pointer list-none items-center gap-3">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: t.color }} />
                  <div className="min-w-0 flex-1">
                    <p className={`truncate font-semibold ${t.activo ? "text-gray-900" : "text-gray-400"}`}>
                      {t.nombre} {!t.activo && <span className="text-xs font-normal">(inactivo)</span>}
                    </p>
                    <p className="truncate text-xs text-gray-500">
                      Comisión:{" "}
                      {t.tipo_comision === "porcentaje_mano_obra"
                        ? `${t.valor_comision}% del valor del servicio`
                        : `$ ${t.valor_comision.toLocaleString("es-CO")} por orden`}
                      {" · "}
                      {t.profile_id ? `usuario: ${nombreDeAcceso((usuarios ?? []).find((u) => u.id === t.profile_id)?.email)}` : "sin usuario"}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm text-marca">Editar</span>
                </summary>
                <div className="mt-3">
                  <FormTecnico tecnico={t} usuarios={usuariosLibres(t.profile_id)} />
                </div>
              </details>
            </li>
          ))}
        </ul>
        <details className="rounded-xl border border-dashed border-gray-300 p-3">
          <summary className="cursor-pointer font-semibold text-marca">+ Nuevo técnico</summary>
          <div className="mt-3">
            <FormTecnico usuarios={usuariosLibres(null)} />
          </div>
        </details>
      </Tarjeta>

      <Tarjeta titulo="Usuarios">
        <details className="mb-4 rounded-xl border border-dashed border-gray-300 p-3">
          <summary className="cursor-pointer font-semibold text-marca">+ Nueva persona (técnico o administrador)</summary>
          <div className="mt-3">
            <FormNuevaPersona />
          </div>
        </details>
        <ul className="divide-y divide-gray-100">
          {(usuarios ?? []).map((u) => (
            <li key={u.id} className="py-3">
              <p className="mb-2 text-sm font-medium text-gray-900">
                Usuario: {nombreDeAcceso(u.email)} {u.id === yo.id && <span className="text-xs text-gray-500">(tú)</span>}
              </p>
              <FormUsuario usuario={u} esYo={u.id === yo.id} />
              {u.id !== yo.id && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-marca">Cambiar contraseña</summary>
                  <FormContrasenaDe id={u.id} />
                </details>
              )}
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}
