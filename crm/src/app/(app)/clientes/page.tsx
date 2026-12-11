import type { Metadata } from "next";
import { requireUsuario } from "@/lib/auth";
import { Proximamente } from "@/components/proximamente";

export const metadata: Metadata = { title: "Clientes" };

export default async function Page() {
  await requireUsuario();
  return <Proximamente titulo="Clientes" fase={2} descripcion="Ficha de cada cliente con su historial y botón Abrir WhatsApp." />;
}
