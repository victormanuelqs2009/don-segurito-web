"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { diaBogota, etapaInfo, formatoFechaCorta, formatoHora, hoyBogota } from "@/lib/formato";
import { nombreChat } from "@/lib/whatsapp-formato";
import type { Etapa } from "@/lib/tipos";
import { Icono } from "@/components/icono";
import { AvatarChat } from "./avatar-chat";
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
  asignado_a: string | null;
  etiquetas: string[];
  asignadoNombre?: string | null;
  /** Foto que el equipo le puso al chat. */
  foto: string | null;
  /** Etapa de la orden más reciente del cliente. */
  etapa: Etapa | null;
}

type Filtro = "todos" | "sin_leer" | "mios" | "sin_asignar";
const FILTROS: { valor: Filtro; nombre: string }[] = [
  { valor: "todos", nombre: "Todos" },
  { valor: "sin_leer", nombre: "Sin leer" },
  { valor: "mios", nombre: "Míos" },
  { valor: "sin_asignar", nombre: "Sin asignar" },
];

function cuando(iso: string | null) {
  if (!iso) return "";
  return diaBogota(iso) === hoyBogota() ? formatoHora(iso) : formatoFechaCorta(iso);
}

/**
 * Migra al CRM todo lo que ya había en WhatsApp. Se toca una vez y sigue sola
 * hasta terminar (Kapso a veces pide pausas). Lo nuevo llega en vivo.
 */
function Migrar() {
  const [estado, setEstado] = useState<EstadoHistorial>({});
  const [corriendo, setCorriendo] = useState(false);
  const [total, setTotal] = useState(0);

  async function correr() {
    setCorriendo(true);
    setEstado({});
    let chats = 0;
    try {
      for (let vuelta = 0; vuelta < 40; vuelta++) {
        const r = await traerHistorial();
        chats += r.chats ?? 0;
        setTotal(chats);
        if (r.error) {
          setEstado(r);
          return;
        }
        if (!r.faltan) {
          setEstado({ ok: chats ? `Listo: migré ${chats} chats. Todo tu WhatsApp está en el CRM.` : "Todo tu WhatsApp ya está en el CRM." });
          return;
        }
        if (r.pausa) await new Promise((ok) => setTimeout(ok, 60_000));
      }
      setEstado({ ok: `Migré ${chats} chats. Toca otra vez para seguir.`, faltan: true });
    } catch {
      setEstado({ error: "Se cortó la conexión. Toca otra vez para seguir." });
    } finally {
      setCorriendo(false);
    }
  }

  return (
    <div className="px-3 pb-2 text-xs">
      <button
        type="button"
        disabled={corriendo}
        onClick={() => void correr()}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
      >
        <Icono nombre="sincronizar" className={`h-4 w-4 ${corriendo ? "animate-spin" : ""}`} />
        {corriendo ? `Migrando chats de WhatsApp… ${total ? `(${total})` : ""}` : "Migrar chats de WhatsApp"}
      </button>
      {estado.ok && <p className="mt-1.5 text-emerald-700">{estado.ok}</p>}
      {estado.error && <p className="mt-1.5 text-rose-700">{estado.error}</p>}
    </div>
  );
}

export function Bandeja({
  yo,
  chats,
  conectado,
  puedeTraer,
  children,
}: {
  yo: string;
  chats: ChatLista[];
  conectado: boolean;
  puedeTraer: boolean;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const activo = path.startsWith("/whatsapp/") ? path.split("/")[2] : null;
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [etiqueta, setEtiqueta] = useState<string | null>(null);
  const etiquetas = useMemo(() => [...new Set(chats.flatMap((c) => c.etiquetas ?? []))].sort(), [chats]);

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    const d = t.replace(/\D/g, "");
    return chats.filter((c) => {
      if (filtro === "sin_leer" && c.no_leidos === 0) return false;
      if (filtro === "mios" && c.asignado_a !== yo) return false;
      if (filtro === "sin_asignar" && c.asignado_a) return false;
      if (etiqueta && !(c.etiquetas ?? []).includes(etiqueta)) return false;
      if (!t) return true;
      return (
        nombreChat(c).toLowerCase().includes(t) ||
        (c.usuario ?? "").toLowerCase().includes(t) ||
        (c.etiquetas ?? []).some((e) => e.toLowerCase().includes(t)) ||
        (d.length >= 3 && (c.telefono ?? "").includes(d))
      );
    });
  }, [chats, q, filtro, etiqueta, yo]);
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
          <div className="-mx-4 mt-2.5 flex gap-1.5 overflow-x-auto px-4 pb-0.5 text-xs">
            {FILTROS.map((f) => (
              <button
                key={f.valor}
                type="button"
                onClick={() => setFiltro(f.valor)}
                aria-pressed={filtro === f.valor}
                className={`shrink-0 rounded-full px-3 py-1.5 font-semibold ${filtro === f.valor ? "bg-[#d9fdd3] text-[#0b6b2f]" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
              >
                {f.nombre}
              </button>
            ))}
            {etiquetas.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setEtiqueta(etiqueta === e ? null : e)}
                aria-pressed={etiqueta === e}
                className={`shrink-0 rounded-full px-3 py-1.5 font-semibold ${etiqueta === e ? "bg-amber-200 text-amber-950" : "bg-amber-50 text-amber-800 hover:bg-amber-100"}`}
              >
                {e}
              </button>
            ))}
          </div>
        </div>

        {!conectado && (
          <p className="mx-3 mb-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            WhatsApp todavía no está conectado del todo: faltan las llaves de Kapso en Vercel (guía, sección G).
          </p>
        )}
        {puedeTraer && <Migrar />}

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
                  <AvatarChat id={c.id} nombre={nombre} foto={c.foto} className="h-12 w-12 text-sm" />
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
                    {(c.campana || c.asignadoNombre || c.etapa || (c.etiquetas ?? []).length > 0) && (
                      <p className="mt-0.5 flex gap-1.5 truncate text-[11px] font-semibold">
                        {c.etapa && <span className={`shrink-0 rounded px-1.5 uppercase ${etapaInfo(c.etapa).color}`}>{etapaInfo(c.etapa).nombre}</span>}
                        {c.asignadoNombre && <span className="text-gray-600">👤 {c.asignadoNombre.split(" ")[0]}</span>}
                        {(c.etiquetas ?? []).slice(0, 3).map((e) => (
                          <span key={e} className="rounded bg-amber-100 px-1.5 text-amber-900">
                            {e}
                          </span>
                        ))}
                        {c.campana && <span className="truncate text-marca">{c.campana}</span>}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
          {visibles.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-gray-500">
              {q || filtro !== "todos" || etiqueta ? "No hay chats que coincidan." : "Aún no hay chats. Cuando un cliente escriba, aparece aquí."}
            </li>
          )}
        </ul>
      </aside>

      {/* Chat abierto (o el aviso de "Elige un chat" en computador) */}
      <section className={`${activo ? "block" : "hidden md:block"} min-h-0 md:h-full`}>{children}</section>
    </div>
  );
}
