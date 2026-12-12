import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FormularioLead } from "./formulario";
import type { Campana } from "@/lib/tipos";

export const metadata: Metadata = { title: "Nuevo lead" };

export default async function NuevoLeadPage({ searchParams }: PageProps<"/leads/nuevo">) {
  await requireAdmin();
  // Llega prellenado desde un chat de WhatsApp.
  const sp = await searchParams;
  const leer = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).slice(0, 500) : "");
  const inicial = { nombre: leer("nombre"), telefono: leer("telefono"), campana_id: leer("campana"), problema: leer("problema") };
  const supabase = await createClient();
  const { data: campanas } = await supabase
    .from("campanas")
    .select("id, nombre, plataforma, mensaje_whatsapp, activa")
    .eq("activa", true)
    .order("nombre")
    .returns<Campana[]>();

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="mb-1 text-2xl font-extrabold text-gray-900">Nuevo lead</h1>
      <p className="mb-4 text-sm text-gray-500">Si el teléfono ya existe, se usa el mismo contacto y se le crea una orden nueva.</p>
      <FormularioLead campanas={campanas ?? []} inicial={inicial} />
    </div>
  );
}
