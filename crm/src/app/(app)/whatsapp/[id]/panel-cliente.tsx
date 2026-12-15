"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { comprimirImagen } from "@/lib/imagen";
import { EQUIPOS, enlaceWhatsApp, etapaInfo, formatoCOP, formatoFechaCorta, formatoFechaHora, formatoTelefono } from "@/lib/formato";
import type { Etapa, TipoEquipo } from "@/lib/tipos";
import { Icono } from "@/components/icono";
import { AvatarChat } from "../avatar-chat";
import { ponerFotoChat, quitarFotoChat } from "../actions";

export type OrdenCliente = {
  id: string;
  numero: number;
  etapa: Etapa;
  tipoEquipo: TipoEquipo;
  problema: string;
  fechaRevision: string | null;
  creada: string;
  tecnico: string | null;
  total: number;
  saldo: number;
};

export const abiertaOrden = (o: { etapa: Etapa }) => o.etapa !== "cobrado" && o.etapa !== "perdido";

/** Tarjeta de una orden del cliente. */
function TarjetaOrden({ o }: { o: OrdenCliente }) {
  const etapa = etapaInfo(o.etapa);
  return (
    <li>
      <Link href={`/ordenes/${o.id}`} className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-3 hover:bg-gray-50 active:bg-gray-100">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gray-100 text-gray-600">
          <Icono nombre={o.tipoEquipo} className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-bold text-gray-900">#{o.numero}</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${etapa.color}`}>{etapa.nombre}</span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-sm text-gray-700">
            {EQUIPOS[o.tipoEquipo]}
            {o.problema ? ` · ${o.problema}` : ""}
          </p>
          <p className="mt-0.5 text-xs text-gray-500">
            {o.fechaRevision && abiertaOrden(o) ? `Visita ${formatoFechaHora(o.fechaRevision)}` : `Creada ${formatoFechaCorta(o.creada)}`}
            {o.tecnico ? ` · ${o.tecnico}` : ""}
          </p>
        </div>
        <div className="shrink-0 text-right text-xs">
          {o.total > 0 && <p className="font-bold text-gray-900 tabular-nums">{formatoCOP(o.total)}</p>}
          {o.saldo > 0 && o.saldo < o.total && <p className="font-semibold text-amber-700 tabular-nums">Debe {formatoCOP(o.saldo)}</p>}
        </div>
      </Link>
    </li>
  );
}

function Accion({ icono, texto, href, onClick, externo, destacado }: { icono: string; texto: string; href?: string; onClick?: () => void; externo?: boolean; destacado?: boolean }) {
  const clase = `flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-xs font-semibold ${
    destacado ? "border-acento bg-acento text-white hover:bg-acento-oscuro" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
  }`;
  const contenido = (
    <>
      <Icono nombre={icono} className="h-5 w-5" />
      {texto}
    </>
  );
  if (href) {
    return externo ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className={clase}>
        {contenido}
      </a>
    ) : (
      <Link href={href} className={clase}>
        {contenido}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={clase}>
      {contenido}
    </button>
  );
}

/**
 * Info del contacto (se abre al tocar el nombre del chat): foto, datos,
 * acciones y todas sus órdenes. Como "Info. del contacto" en WhatsApp.
 */
export function PanelCliente(p: {
  id: string;
  nombre: string;
  foto: string | null;
  telefono: string | null;
  usuario: string | null;
  barrio: string | null;
  direccion: string | null;
  campana: string | null;
  anuncio: string | null;
  clienteId: string | null;
  nuevoLead: string;
  ordenes: OrdenCliente[];
  onCrearOrden: (() => void) | null;
  onCerrar: () => void;
}) {
  const router = useRouter();
  const archivo = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [guardando, startTransition] = useTransition();

  // Cerrar con Escape.
  const { onCerrar } = p;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar]);

  const abiertas = p.ordenes.filter(abiertaOrden);
  const cerradas = p.ordenes.filter((o) => !abiertaOrden(o));
  const cobrado = p.ordenes.filter((o) => o.etapa === "cobrado").reduce((s, o) => s + o.total, 0);
  const debe = p.ordenes.reduce((s, o) => s + o.saldo, 0);
  const lugar = [p.direccion, p.barrio].filter(Boolean).join(" · ");

  function cambiarFoto(f: File | undefined) {
    if (!f) return;
    setError(null);
    startTransition(async () => {
      const lista = await comprimirImagen(f, 512, 0.85);
      const fd = new FormData();
      fd.set("foto", lista);
      const r = await ponerFotoChat(p.id, fd);
      if (r.error) setError(r.error);
      else router.refresh();
      if (archivo.current) archivo.current.value = "";
    });
  }

  function quitarFoto() {
    setError(null);
    startTransition(async () => {
      const r = await quitarFotoChat(p.id);
      if (r.error) setError(r.error);
      else router.refresh();
    });
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onClick={p.onCerrar}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Info de ${p.nombre}`}
        className="safe-bottom flex h-full w-full max-w-md flex-col overflow-y-auto bg-[#f0f2f5] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 z-10 flex min-h-14 items-center gap-2 border-b border-gray-200 bg-white px-2 pt-[env(safe-area-inset-top)]">
          <button type="button" onClick={p.onCerrar} aria-label="Cerrar" className="grid h-10 w-10 place-items-center rounded-full text-gray-600 hover:bg-gray-100">
            <Icono nombre="izquierda" className="h-6 w-6" grosor={2.2} />
          </button>
          <p className="text-base font-bold text-gray-900">Info. del contacto</p>
        </header>

        {/* Foto y datos */}
        <section className="flex flex-col items-center bg-white px-4 pt-5 pb-4 text-center">
          <AvatarChat id={p.id} nombre={p.nombre} foto={p.foto} className="h-28 w-28 text-3xl" />
          <div className="mt-2 flex gap-3 text-xs font-semibold">
            <label className={`cursor-pointer text-marca hover:underline ${guardando ? "pointer-events-none opacity-60" : ""}`}>
              {guardando ? "Guardando…" : p.foto ? "Cambiar foto" : "Poner foto"}
              <input ref={archivo} type="file" accept="image/*" className="sr-only" onChange={(e) => cambiarFoto(e.target.files?.[0])} />
            </label>
            {p.foto && !guardando && (
              <button type="button" onClick={quitarFoto} className="text-rose-700 hover:underline">
                Quitar
              </button>
            )}
          </div>
          {!p.foto && <p className="mt-1 max-w-xs text-[11px] text-gray-500">WhatsApp no comparte la foto de perfil de los clientes con el CRM; puedes ponerle una aquí.</p>}
          {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}
          <h2 className="mt-3 text-xl font-bold text-gray-900">{p.nombre}</h2>
          {p.telefono && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(`+${p.telefono}`).then(() => {
                  setCopiado(true);
                  setTimeout(() => setCopiado(false), 1500);
                });
              }}
              className="mt-0.5 text-[15px] text-gray-600 hover:text-gray-900"
              title="Copiar número"
            >
              {formatoTelefono(p.telefono)} <span className="text-xs text-gray-400">{copiado ? "· copiado" : "· copiar"}</span>
            </button>
          )}
          {p.usuario && <p className="text-sm text-gray-500">@{p.usuario}</p>}
          {lugar && (
            <p className="mt-1 flex items-center gap-1 text-sm text-gray-600">
              <Icono nombre="ubicacion" className="h-4 w-4" /> {lugar}
            </p>
          )}
          {(p.campana || p.anuncio) && (
            <p className="mt-2 rounded-full bg-marca-claro px-3 py-1 text-xs font-semibold text-marca">
              {p.anuncio ? `Llegó por el anuncio: ${p.anuncio}` : `Campaña: ${p.campana}`}
            </p>
          )}
        </section>

        {/* Acciones */}
        <section className="grid grid-cols-4 gap-2 bg-white px-4 pb-4">
          {p.onCrearOrden && <Accion icono="mas_circulo" texto="Crear orden" onClick={p.onCrearOrden} destacado />}
          {p.telefono && <Accion icono="telefono" texto="Llamar" href={`tel:+${p.telefono}`} externo />}
          {p.telefono && <Accion icono="whatsapp" texto="WhatsApp" href={enlaceWhatsApp(p.telefono)} externo />}
          {p.clienteId ? (
            <Accion icono="clientes" texto="Ver contacto" href={`/clientes/${p.clienteId}`} />
          ) : (
            <Accion icono="usuario" texto="Crear lead" href={`/leads/nuevo?${p.nuevoLead}`} />
          )}
        </section>

        {/* Resumen */}
        {p.ordenes.length > 0 && (
          <section className="mt-2 grid grid-cols-3 divide-x divide-gray-100 bg-white py-3 text-center">
            <div>
              <p className="text-lg font-extrabold text-gray-900 tabular-nums">{p.ordenes.length}</p>
              <p className="text-[11px] text-gray-500">{p.ordenes.length === 1 ? "orden" : "órdenes"}</p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-emerald-700 tabular-nums">{formatoCOP(cobrado)}</p>
              <p className="text-[11px] text-gray-500">pagado</p>
            </div>
            <div>
              <p className={`text-lg font-extrabold tabular-nums ${debe > 0 ? "text-amber-700" : "text-gray-400"}`}>{formatoCOP(debe)}</p>
              <p className="text-[11px] text-gray-500">por cobrar</p>
            </div>
          </section>
        )}

        {/* Órdenes */}
        <section className="mt-2 flex-1 bg-white px-4 py-3">
          <h3 className="mb-2 text-sm font-bold text-gray-900">
            {abiertas.length > 0 ? `En curso (${abiertas.length})` : "Órdenes"}
          </h3>
          {p.ordenes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 p-4 text-center text-sm text-gray-500">
              {p.clienteId ? "Este contacto todavía no tiene órdenes." : "Todavía no es contacto del CRM. Al crear la orden queda guardado."}
              {p.onCrearOrden && (
                <button type="button" onClick={p.onCrearOrden} className="mx-auto mt-3 flex min-h-10 items-center gap-1 rounded-full bg-acento px-4 text-sm font-bold text-white hover:bg-acento-oscuro">
                  <Icono nombre="mas_circulo" className="h-4 w-4" grosor={2.4} /> Crear orden
                </button>
              )}
            </div>
          ) : (
            <>
              {abiertas.length > 0 && (
                <ul className="space-y-2">
                  {abiertas.map((o) => (
                    <TarjetaOrden key={o.id} o={o} />
                  ))}
                </ul>
              )}
              {cerradas.length > 0 && (
                <>
                  <h3 className={`mb-2 text-sm font-bold text-gray-900 ${abiertas.length ? "mt-4" : ""}`}>Historial ({cerradas.length})</h3>
                  <ul className="space-y-2">
                    {cerradas.map((o) => (
                      <TarjetaOrden key={o.id} o={o} />
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </section>
      </aside>
    </div>
  );
}
