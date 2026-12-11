import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PLATAFORMAS } from "@/lib/formato";
import type { Campana } from "@/lib/tipos";
import { Tarjeta } from "@/components/ui";
import { FormCampana } from "./formulario-campana";

export const metadata: Metadata = { title: "Administración" };

export default async function AdministracionPage() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: campanas }, { data: config }, { data: leads }] = await Promise.all([
    supabase.from("campanas").select("id, nombre, plataforma, mensaje_whatsapp, activa").order("activa", { ascending: false }).order("nombre").returns<Campana[]>(),
    supabase.from("configuracion_negocio").select("telefono_whatsapp").eq("id", 1).maybeSingle(),
    supabase.from("ordenes").select("campana_id"),
  ]);
  const telefono = config?.telefono_whatsapp ?? "573226145318";
  const conteo = new Map<string, number>();
  for (const o of leads ?? []) if (o.campana_id) conteo.set(o.campana_id, (conteo.get(o.campana_id) ?? 0) + 1);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold text-gray-900">Administración</h1>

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
        <p className="text-sm text-gray-500">Crear y editar técnicos (comisión, color, usuario) llega en la Fase 3.</p>
      </Tarjeta>
      <Tarjeta titulo="Gastos">
        <p className="text-sm text-gray-500">Registro de gastos y pauta llega en la Fase 4, junto al panel financiero.</p>
      </Tarjeta>
    </div>
  );
}
