"use client";

import { useState } from "react";
import { enlaceWhatsApp } from "@/lib/formato";
import { claseBotonSecundario } from "@/components/ui";
import { Icono } from "@/components/icono";

/**
 * Botones de un PDF (orden de servicio, recibo de abono o comprobante):
 * descargarlo y enviarlo por WhatsApp.
 *
 * Nunca abre el PDF en otra pestaña: en la app de Android eso abría una
 * segunda ventana de la app. Se descarga como archivo y el celular lo abre
 * con su visor de PDF.
 */
export function BotonesPDF({
  url,
  archivo,
  telefono,
  mensaje,
  compacto,
}: {
  url: string;
  archivo: string;
  telefono: string;
  mensaje: string;
  compacto?: boolean;
}) {
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function obtener() {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error("No se pudo generar el PDF");
    return new File([await r.blob()], archivo, { type: "application/pdf" });
  }

  function guardar(f: File) {
    const enlace = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = enlace;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(enlace), 30_000);
  }

  async function descargar() {
    setOcupado(true);
    setEstado("Preparando PDF…");
    try {
      guardar(await obtener());
      setEstado("PDF descargado. Lo encuentras en Descargas.");
    } catch (e) {
      setEstado(e instanceof Error ? e.message : "No se pudo descargar");
    } finally {
      setOcupado(false);
    }
  }

  async function enviar() {
    setOcupado(true);
    setEstado("Preparando PDF…");
    try {
      const f = await obtener();
      if (navigator.canShare?.({ files: [f] })) {
        await navigator.share({ files: [f], text: mensaje });
        setEstado(null);
        return;
      }
      // Sin "compartir archivo" (computador): se descarga y se abre WhatsApp.
      guardar(f);
      window.open(enlaceWhatsApp(telefono, mensaje), "_blank", "noopener");
      setEstado("Se descargó el PDF: adjúntalo en el chat de WhatsApp que se abrió.");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return setEstado(null);
      setEstado(e instanceof Error ? e.message : "No se pudo compartir");
    } finally {
      setOcupado(false);
    }
  }

  if (compacto) {
    return (
      <span className="flex shrink-0 items-center gap-1">
        <button type="button" onClick={descargar} disabled={ocupado} aria-label="Descargar PDF" title="Descargar PDF" className="flex h-10 w-10 items-center justify-center rounded-xl text-marca hover:bg-marca-claro disabled:opacity-50">
          <Icono nombre="descargar" className="h-5 w-5" />
        </button>
        <button type="button" onClick={enviar} disabled={ocupado} aria-label="Enviar PDF por WhatsApp" title="Enviar por WhatsApp" className="flex h-10 w-10 items-center justify-center rounded-xl text-[#1fae53] hover:bg-emerald-50 disabled:opacity-50">
          <Icono nombre="compartir" className="h-5 w-5" />
        </button>
        {estado && <span className="sr-only" aria-live="polite">{estado}</span>}
      </span>
    );
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={descargar} disabled={ocupado} className={claseBotonSecundario}>
          <Icono nombre="descargar" className="h-5 w-5" />
          Descargar
        </button>
        <button
          type="button"
          onClick={enviar}
          disabled={ocupado}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#1fae53] px-4 py-2.5 font-semibold text-white shadow-[0_4px_12px_-4px_rgb(31_174_83/0.6)] hover:bg-[#189446] disabled:opacity-60"
        >
          Enviar
          <span className="hidden min-[380px]:inline">por WhatsApp</span>
        </button>
      </div>
      {estado && <p className="text-sm text-gray-600" aria-live="polite">{estado}</p>}
    </div>
  );
}
