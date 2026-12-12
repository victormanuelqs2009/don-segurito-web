import type { Metadata } from "next";
import { Icono } from "@/components/icono";

export const metadata: Metadata = { title: "WhatsApp" };

/** En computador, el lado derecho mientras no hay un chat abierto. En el celular se ve la lista. */
export default function WhatsAppPage() {
  return (
    <div className="hidden h-full flex-col items-center justify-center gap-3 bg-[#f7f5f2] p-8 text-center md:flex">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-white text-[#1fae53] shadow-sm">
        <Icono nombre="whatsapp" className="h-8 w-8" />
      </span>
      <p className="text-lg font-bold text-gray-800">Elige un chat</p>
      <p className="max-w-xs text-sm text-gray-500">Los mensajes nuevos aparecen solos. Lo que respondas aquí también se ve en el celular.</p>
    </div>
  );
}
