"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { comprimirImagen } from "@/lib/imagen";
import { Icono } from "@/components/icono";
import { MensajeError } from "@/components/ui";
import { enviarMensaje, marcarLeido, type EstadoEnvio } from "../actions";

/** Al abrir el chat, quita el contador de no leídos. */
export function MarcarLeido({ conversacionId, noLeidos }: { conversacionId: string; noLeidos: number }) {
  useEffect(() => {
    if (noLeidos > 0) void marcarLeido(conversacionId);
  }, [conversacionId, noLeidos]);
  return null;
}

/** Lleva la vista al último mensaje al abrir y cuando llega uno nuevo. */
export function BajarAlFinal({ cantidad }: { cantidad: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const primera = useRef(true);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "end", behavior: primera.current ? "instant" : "smooth" });
    primera.current = false;
  }, [cantidad]);
  return <div ref={ref} aria-hidden />;
}

export function Escribir({ conversacionId, deshabilitado }: { conversacionId: string; deshabilitado?: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [estado, accion, enviando] = useActionState<EstadoEnvio, FormData>(
    async (prev, datos) => {
      const archivo = datos.get("foto");
      if (archivo instanceof File && archivo.size > 0) datos.set("foto", await comprimirImagen(archivo));
      const r = await enviarMensaje(conversacionId, prev, datos);
      if (r.enviado) {
        form.current?.reset();
        setFoto(null);
      }
      return r;
    },
    {},
  );

  return (
    <form ref={form} action={accion} className="rounded-2xl border border-gray-200 bg-white p-2 shadow-[0_4px_16px_-8px_rgb(16_24_40/0.25)]">
      {foto && (
        <p className="mb-2 flex items-center gap-2 rounded-lg bg-gray-50 px-2 py-1.5 text-sm text-gray-700">
          <Icono nombre="camara" className="h-4 w-4" />
          <span className="truncate">{foto}</span>
          <button
            type="button"
            className="ml-auto text-xs font-semibold text-rose-700"
            onClick={() => {
              const input = form.current?.elements.namedItem("foto") as HTMLInputElement | null;
              if (input) input.value = "";
              setFoto(null);
            }}
          >
            Quitar
          </button>
        </p>
      )}
      <div className="flex items-end gap-2">
        <label className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-xl text-gray-500 hover:bg-gray-100" title="Enviar foto">
          <Icono nombre="camara" className="h-6 w-6" />
          <span className="sr-only">Enviar foto</span>
          <input
            type="file"
            name="foto"
            accept="image/*"
            className="sr-only"
            disabled={deshabilitado}
            onChange={(e) => setFoto(e.target.files?.[0]?.name ?? null)}
          />
        </label>
        <textarea
          name="texto"
          rows={1}
          placeholder={foto ? "Pie de foto (opcional)" : "Escribe un mensaje"}
          aria-label="Mensaje"
          disabled={deshabilitado}
          maxLength={4096}
          className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none rounded-xl bg-gray-50 px-3 py-2.5 text-base text-gray-900 outline-none placeholder:text-gray-400 focus:bg-white focus:ring-2 focus:ring-marca/20"
          onKeyDown={(e) => {
            // En computador: Enter envía, Shift+Enter hace salto de línea.
            if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
              e.preventDefault();
              form.current?.requestSubmit();
            }
          }}
        />
        <button
          disabled={enviando || deshabilitado}
          aria-label="Enviar"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#1fae53] text-white hover:bg-[#189446] disabled:opacity-50"
        >
          <Icono nombre="enviar" className={`h-5 w-5 ${enviando ? "animate-pulse" : ""}`} grosor={2} />
        </button>
      </div>
      {estado.error && (
        <div className="mt-2">
          <MensajeError error={estado.error} />
        </div>
      )}
      {deshabilitado && <p className="mt-1 px-1 text-xs text-gray-500">Para responder desde aquí falta conectar WhatsApp (llaves de Kapso).</p>}
    </form>
  );
}
