import type { Metadata } from "next";
import { requireUsuario } from "@/lib/auth";
import { Proximamente } from "@/components/proximamente";

export const metadata: Metadata = { title: "Órdenes" };

export default async function Page() {
  await requireUsuario();
  return <Proximamente titulo="Órdenes" fase={2} descripcion="Tablero kanban por etapa (admin) y lista por etapa en el celular." />;
}
