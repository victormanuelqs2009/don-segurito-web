"use client";

import Link from "next/link";
import { useState } from "react";
import { enviarPdfOrden } from "../../whatsapp/actions";
import { enlaceWhatsApp } from "@/lib/formato";
import { claseBotonSecundario } from "@/components/ui";
import { Icono } from "@/components/icono";

/**
 * Botones de un PDF (orden de servicio, recibo de abono o comprobante):
 * descargarlo y enviarlo por WhatsApp.
 *
 * Con "directo" (admin y WhatsApp conectado) se envía desde el CRM sin salir
 * de la app. Si el cliente no ha escrito en 24 horas, se usa el celular.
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
  directo,
}: {
  directo?: { ordenId: string; pagoId?: string };
  url: string;
  archivo: string;
  telefono: string;
  mensaje: string;
  compacto?: boolean;
}) {
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [chat, setChat] = useState<string | null>(null);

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
    setChat(null);
    setEstado(directo ? "Enviando por WhatsApp…" : "Preparando PDF…");
    let aviso: string | null = null;
    if (directo) {
      const r = await enviarPdfOrden(directo.ordenId, directo.pagoId ?? null, mensaje);
      if (r.ok) {
        setOcupado(false);
        setChat(r.chatId);
        return setEstado("✓ Enviado por WhatsApp.");
      }
      if (!r.usarCelular) {
        setOcupado(false);
        return setEstado(r.error);
      }
      aviso = `${r.error} Envíalo desde tu WhatsApp:`;
      setEstado(aviso);
    }
    try {
      const f = await obtener();
      if (navigator.canShare?.({ files: [f] })) {
        await navigator.share({ files: [f], text: mensaje });
        setEstado(aviso);
        return;
      }
      // Sin "compartir archivo" (computador): se descarga y se abre WhatsApp.
      guardar(f);
      window.open(enlaceWhatsApp(telefono, mensaje), "_blank", "noopener");
      setEstado(`${aviso ? `${aviso} ` : ""}Se descargó el PDF: adjúntalo en el chat de WhatsApp que se abrió.`);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return setEstado(aviso);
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
        {estado?.startsWith("✓") && <span className="text-xs font-semibold text-emerald-700">Enviado</span>}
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
      {estado && (
        <p className="text-sm text-gray-600" aria-live="polite">
          {estado}{" "}
          {chat && (
            <Link href={`/whatsapp/${chat}`} className="font-semibold text-marca underline">
              Ver chat
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
