"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { comprimirImagen, extension } from "@/lib/imagen";
import { formatoCOP } from "@/lib/formato";
import { claseBoton, claseBotonSecundario, claseInput, MensajeError } from "@/components/ui";
import { Icono } from "@/components/icono";
import { agregarRepuesto, borrarFoto, borrarRepuesto, registrarFoto, type EstadoAccion } from "../actions";

export type Repuesto = {
  id: string;
  descripcion: string;
  cantidad: number;
  precio_cliente: number;
  costo_negocio: number;
};

export type Foto = { id: string; descripcion: string | null; url: string | null };

export function Repuestos({ ordenId, repuestos, editable }: { ordenId: string; repuestos: Repuesto[]; editable: boolean }) {
  const [estado, accion, enviando] = useActionState<EstadoAccion, FormData>(agregarRepuesto.bind(null, ordenId), {});
  const [borrando, startBorrar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  return (
    <div className="space-y-3">
      {repuestos.length ? (
        <ul className="divide-y divide-gray-100">
          {repuestos.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="font-medium text-gray-900">
                  {r.cantidad > 1 && <span className="text-gray-500">{r.cantidad} × </span>}
                  {r.descripcion}
                </p>
                <p className="text-xs text-gray-500">
                  Cliente {formatoCOP(r.precio_cliente)} c/u · Costo {formatoCOP(r.costo_negocio)} c/u
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-semibold text-gray-900">{formatoCOP(r.precio_cliente * r.cantidad)}</span>
                {editable && (
                  <button
                    type="button"
                    disabled={borrando}
                    aria-label={`Borrar ${r.descripcion}`}
                    onClick={() =>
                      startBorrar(async () => {
                        const res = await borrarRepuesto(ordenId, r.id);
                        setError(res.error ?? null);
                      })
                    }
                    className="rounded-lg px-2 py-1 text-rose-600 active:bg-rose-50"
                  >
                    ✕
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-500">Sin repuestos.</p>
      )}
      <MensajeError error={error} />

      {editable &&
        (abierto ? (
          <form
            ref={form}
            action={async (fd) => {
              await accion(fd);
              form.current?.reset();
            }}
            className="space-y-2 rounded-xl bg-gray-50 p-3"
          >
            <input name="descripcion" placeholder="Repuesto (ej: bomba de desagüe)" className={claseInput} />
            <div className="grid grid-cols-3 gap-2">
              <label className="text-xs text-gray-600">
                Cantidad
                <input name="cantidad" type="number" min={1} defaultValue={1} inputMode="numeric" className={`${claseInput} mt-1`} />
              </label>
              <label className="text-xs text-gray-600">
                Precio al cliente c/u
                <input name="precio_cliente" inputMode="numeric" placeholder="$" className={`${claseInput} mt-1`} />
              </label>
              <label className="text-xs text-gray-600">
                Nos costó c/u
                <input name="costo_negocio" inputMode="numeric" placeholder="$" className={`${claseInput} mt-1`} />
              </label>
            </div>
            <MensajeError error={estado.error} />
            <div className="flex gap-2">
              <button disabled={enviando} className={`${claseBoton} flex-1`}>
                {enviando ? "Agregando…" : "Agregar"}
              </button>
              <button type="button" onClick={() => setAbierto(false)} className={claseBotonSecundario}>
                Cerrar
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setAbierto(true)} className={`${claseBotonSecundario} w-full`}>
            + Agregar repuesto
          </button>
        ))}
    </div>
  );
}

export function Fotos({ ordenId, fotos, editable }: { ordenId: string; fotos: Foto[]; editable: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startBorrar] = useTransition();

  async function subir(archivos: FileList) {
    setError(null);
    const supabase = createClient();
    const lista = Array.from(archivos);
    for (let i = 0; i < lista.length; i++) {
      setSubiendo(`Subiendo ${i + 1} de ${lista.length}…`);
      const f = await comprimirImagen(lista[i]);
      const path = `${ordenId}/foto-${Date.now()}-${i}.${extension(f)}`;
      const { error: e } = await supabase.storage.from("orden-fotos").upload(path, f, { contentType: f.type || "image/jpeg" });
      if (e) {
        setError(`No se pudo subir una foto: ${e.message}`);
        continue;
      }
      const r = await registrarFoto(ordenId, path, null);
      if (r.error) setError(r.error);
    }
    setSubiendo(null);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {fotos.length ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {fotos.map((f) => (
            <li key={f.id} className="group relative aspect-square overflow-hidden rounded-xl bg-gray-100">
              {f.url && (
                <a href={f.url} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt={f.descripcion ?? "Foto de la orden"} className="h-full w-full object-cover" loading="lazy" />
                </a>
              )}
              {editable && (
                <button
                  type="button"
                  aria-label="Borrar foto"
                  onClick={() =>
                    startBorrar(async () => {
                      const r = await borrarFoto(ordenId, f.id);
                      setError(r.error ?? null);
                    })
                  }
                  className="absolute right-1 top-1 rounded-full bg-black/60 px-2 py-0.5 text-sm text-white"
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-gray-500">Sin fotos.</p>
      )}
      <MensajeError error={error} />
      {editable && (
        <>
          <input
            ref={input}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => e.target.files?.length && void subir(e.target.files)}
          />
          <button type="button" disabled={Boolean(subiendo)} onClick={() => input.current?.click()} className={`${claseBotonSecundario} w-full`}>
            {!subiendo && <Icono nombre="camara" className="h-5 w-5" />}
            {subiendo ?? "Agregar fotos"}
          </button>
        </>
      )}
    </div>
  );
}
