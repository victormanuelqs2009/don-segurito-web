import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FormularioLead } from "./formulario";
import type { Campana } from "@/lib/tipos";

export const metadata: Metadata = { title: "Nuevo lead" };

export default async function NuevoLeadPage() {
  await requireAdmin();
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
      <p className="mb-4 text-sm text-gray-500">Si el teléfono ya existe, se usa el mismo cliente y se le crea una orden nueva.</p>
      <FormularioLead campanas={campanas ?? []} />
    </div>
  );
}
