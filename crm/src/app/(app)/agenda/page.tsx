import type { Metadata } from "next";
import { requireUsuario } from "@/lib/auth";
import { Proximamente } from "@/components/proximamente";

export const metadata: Metadata = { title: "Agenda" };

export default async function Page() {
  await requireUsuario();
  return <Proximamente titulo="Agenda" fase={3} descripcion="Calendario semanal y diario de revisiones, con color por técnico." />;
}
