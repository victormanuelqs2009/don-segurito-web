import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Proximamente } from "@/components/proximamente";

export const metadata: Metadata = { title: "Nuevo lead" };

export default async function Page() {
  await requireAdmin();
  return <Proximamente titulo="Nuevo lead" fase={2} descripcion="Formulario corto: nombre, teléfono, campaña y problema." />;
}
