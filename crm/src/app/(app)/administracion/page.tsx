import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Proximamente } from "@/components/proximamente";

export const metadata: Metadata = { title: "Administración" };

export default async function Page() {
  await requireAdmin();
  return <Proximamente titulo="Administración" fase={2} descripcion="Técnicos, campañas y gastos." />;
}
