"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { diaBogota, formatoFechaCorta, formatoHora, hoyBogota } from "@/lib/formato";
import { nombreChat } from "@/lib/whatsapp-formato";
import { Avatar } from "@/components/ui";
import { Icono } from "@/components/icono";
import { EnVivo } from "./en-vivo";
import { traerHistorial, type EstadoHistorial } from "./actions";

export interface ChatLista {
  id: string;
  telefono: string | null;
  usuario: string | null;
  nombre: string | null;
  ultimo_texto: string | null;
  ultimo_at: string | null;
  no_leidos: number;
  cliente_id: string | null;
  clienteNombre: string | null;
  campana: string | null;
}

function cuando(iso: string | null) {
  if (!iso) return "";
  return diaBogota(iso) === hoyBogota() ? formatoHora(iso) : formatoFechaCorta(iso);
}

function TraerHistorial() {
  const [estado, accion, trayendo] = useActionState<EstadoHistorial>(traerHistorial, {});
  return (
    <form action={accion} className="px-3 pb-2">
      <button
        disabled={trayendo}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
      >
        <Icono nombre="sincronizar" className={`h-4 w-4 ${trayendo ? "animate-spin" : ""}`} />
        {trayendo ? "Trayendo chats anteriores…" : estado.faltan ? "Seguir trayendo chats" : "Traer chats anteriores"}
      </button>
      {estado.ok && <p className="mt-1.5 text-xs text-emerald-700">{estado.ok}</p>}
      {estado.error && <p className="mt-1.5 text-xs text-rose-700">{estado.error}</p>}
    </form>
  );
}

export function Bandeja({
  chats,
  conectado,
  puedeTraer,
  children,
}: {
  chats: ChatLista[];
  conectado: boolean;
  puedeTraer: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const activo = path.startsWith("/whatsapp/") ? path.split("/")[2] : null;
  const [q, setQ] = useState("");

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return chats;
    const d = t.replace(/\D/g, "");
    return chats.filter(
      (c) =>
        nombreChat(c).toLowerCase().includes(t) ||
        (c.usuario ?? "").toLowerCase().includes(t) ||
        (d.length >= 3 && (c.telefono ?? "").includes(d)),
    );
  }, [chats, q]);
  const sinLeer = chats.filter((c) => c.no_leidos > 0).length;

  return (
    <div className="-mx-4 -mt-5 md:mx-0 md:mt-0 md:grid md:h-[calc(100dvh-4.5rem)] md:grid-cols-[minmax(300px,380px)_1fr] md:overflow-hidden md:rounded-2xl md:border md:border-gray-200 md:bg-white md:shadow-sm">
      <EnVivo tabla="wa_conversaciones" canal="wa-bandeja" />

      {/* Lista de chats: en el celular solo cuando no hay un chat abierto */}
      <aside className={`${activo ? "hidden md:flex" : "flex"} min-h-0 flex-col bg-white md:border-r md:border-gray-200`}>
        <div className="px-4 pt-4 pb-3">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="text-2xl font-extrabold text-gray-900">WhatsApp</h1>
            {sinLeer > 0 && (
              <span className="rounded-full bg-[#1fae53] px-2 py-0.5 text-xs font-bold text-white">
                {sinLeer} sin leer
              </span>
            )}
          </div>
          <div className="relative mt-3">
            <Icono nombre="buscar" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por nombre o número"
              aria-label="Buscar chat"
              className="block min-h-10 w-full rounded-full bg-gray-100 pr-3 pl-9 text-[15px] text-gray-900 outline-none placeholder:text-gray-500 focus:bg-white focus:ring-2 focus:ring-[#1fae53]/30"
            />
          </div>
        </div>

        {!conectado && (
          <p className="mx-3 mb-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            WhatsApp todavía no está conectado del todo: faltan las llaves de Kapso en Vercel (guía, sección G).
          </p>
        )}
        {puedeTraer && <TraerHistorial />}

        <ul className="min-h-0 flex-1 divide-y divide-gray-100 md:overflow-y-auto">
          {visibles.map((c) => {
            const nombre = nombreChat(c);
            const nuevo = c.no_leidos > 0;
            const on = c.id === activo;
            return (
              <li key={c.id}>
                <Link
                  href={`/whatsapp/${c.id}`}
                  className={`flex items-center gap-3 px-4 py-3 ${on ? "bg-[#f0f2f5]" : "hover:bg-gray-50 active:bg-gray-100"}`}
                  aria-current={on ? "page" : undefined}
                >
                  <Avatar nombre={nombre.replace(/^@/, "")} className="h-12 w-12 text-sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <p className={`truncate text-[15px] ${nuevo ? "font-extrabold text-gray-900" : "font-semibold text-gray-800"}`}>{nombre}</p>
                      <span className={`ml-auto shrink-0 text-xs tabular-nums ${nuevo ? "font-bold text-[#1fae53]" : "text-gray-500"}`}>{cuando(c.ultimo_at)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p className={`truncate text-sm ${nuevo ? "font-medium text-gray-800" : "text-gray-500"}`}>
                        {!c.cliente_id && <span className="mr-1 font-semibold text-acento-oscuro">Nuevo ·</span>}
                        {c.ultimo_texto || "Sin mensajes"}
                      </p>
                      {nuevo && (
                        <span className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[#1fae53] px-1.5 text-[11px] font-bold text-white tabular-nums">
                          {c.no_leidos}
                        </span>
                      )}
                    </div>
                    {c.campana && <p className="mt-0.5 truncate text-[11px] font-semibold text-marca">{c.campana}</p>}
                  </div>
                </Link>
              </li>
            );
          })}
          {visibles.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-gray-500">
              {q ? "No hay chats que coincidan." : "Aún no hay chats. Cuando un cliente escriba, aparece aquí."}
            </li>
          )}
        </ul>
      </aside>

      {/* Chat abierto (o el aviso de "Elige un chat" en computador) */}
      <section className={`${activo ? "block" : "hidden md:block"} min-h-0 md:h-full`}>{children}</section>
    </div>
  );
}
