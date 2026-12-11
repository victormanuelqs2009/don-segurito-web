"use client";

import { useState } from "react";
import { enlaceWhatsApp, formatoCOP } from "@/lib/formato";
import { claseBotonSecundario } from "@/components/ui";
import { Icono } from "@/components/icono";

/**
 * Botones del comprobante: ver PDF y compartir por WhatsApp.
 * En el celular usa "Compartir" del sistema para enviar el archivo PDF.
 * Si no se puede (computador), descarga el PDF y abre WhatsApp con un mensaje.
 */
export function CompartirComprobante({
  ordenId,
  numero,
  telefono,
  nombreCliente,
  total,
  tipo = "comprobante",
}: {
  ordenId: string;
  numero: number;
  telefono: string;
  nombreCliente: string;
  total: number;
  tipo?: "comprobante" | "orden-servicio";
}) {
  const [estado, setEstado] = useState<string | null>(null);
  const url = `/ordenes/${ordenId}/${tipo}`;
  const nombreDoc = tipo === "orden-servicio" ? "la orden de servicio" : "el comprobante de servicio";
  const mensaje =
    tipo === "orden-servicio"
      ? `Hola ${nombreCliente.split(" ")[0]}, te compartimos la orden de servicio N.º ${numero} de Don Segurito por ${formatoCOP(total)}, con el abono, el saldo y la cuenta para transferir. ¡Gracias por confiar en nosotros!`
      : `Hola ${nombreCliente.split(" ")[0]}, te compartimos ${nombreDoc} N.º ${numero} de Don Segurito por ${formatoCOP(total)}. ¡Gracias por confiar en nosotros!`;

  async function compartir() {
    setEstado("Preparando PDF…");
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error("No se pudo generar el PDF");
      const blob = await r.blob();
      const archivo = new File([blob], `${tipo}-${numero}-don-segurito.pdf`, { type: "application/pdf" });
      if (navigator.canShare?.({ files: [archivo] })) {
        await navigator.share({ files: [archivo], text: mensaje, title: `${tipo === "orden-servicio" ? "Orden de servicio" : "Comprobante"} ${numero}` });
        setEstado(null);
        return;
      }
      // Sin "compartir archivo": descargar y abrir WhatsApp.
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = archivo.name;
      a.click();
      window.open(enlaceWhatsApp(telefono, mensaje), "_blank", "noopener");
      setEstado("Se descargó el PDF: adjúntalo en el chat de WhatsApp que se abrió.");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return setEstado(null);
      setEstado(e instanceof Error ? e.message : "No se pudo compartir");
    }
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <a href={url} target="_blank" rel="noopener noreferrer" className={claseBotonSecundario}>
          <Icono nombre="documento" className="h-5 w-5" />
          Ver PDF
        </a>
        <button
          type="button"
          onClick={compartir}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#1fae53] px-4 py-2.5 font-semibold text-white shadow-[0_4px_12px_-4px_rgb(31_174_83/0.6)] hover:bg-[#189446]"
        >
          Enviar
          <span className="hidden min-[380px]:inline">por WhatsApp</span>
        </button>
      </div>
      {estado && <p className="text-sm text-gray-600">{estado}</p>}
    </div>
  );
}
