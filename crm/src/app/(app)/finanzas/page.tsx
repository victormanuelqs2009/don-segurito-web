import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Proximamente } from "@/components/proximamente";

export const metadata: Metadata = { title: "Finanzas" };

export default async function Page() {
  await requireAdmin();
  return <Proximamente titulo="Finanzas" fase={4} descripcion="Ingresos, repuestos, comisiones, pauta, utilidad neta y ROAS por campaña." />;
}
