import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Proximamente } from "@/components/proximamente";

export const metadata: Metadata = { title: "Comisiones" };

export default async function Page() {
  await requireAdmin();
  return <Proximamente titulo="Comisiones" fase={4} descripcion="Liquidación de comisiones por técnico y rango de fechas." />;
}
