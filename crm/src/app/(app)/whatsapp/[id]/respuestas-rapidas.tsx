"use client";

import { useState, useTransition } from "react";
import { claseInput } from "@/components/ui";
import { borrarRespuestaRapida, guardarRespuestaRapida, type RespuestaRapida } from "../actions";

/**
 * Respuestas rápidas del equipo: se tocan y quedan escritas en el chat para
 * revisarlas antes de enviar. "{nombre}" se cambia por el nombre del cliente.
 */
export function RespuestasRapidas(p: { iniciales: RespuestaRapida[]; nombre: string; onElegir: (texto: string) => void; onCerrar: () => void }) {
  const [lista, setLista] = useState(p.iniciales);
  const [q, setQ] = useState("");
  const [nueva, setNueva] = useState<{ titulo: string; texto: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, startTransition] = useTransition();

  const t = q.trim().toLowerCase();
  const visibles = t ? lista.filter((r) => r.titulo.toLowerCase().includes(t) || r.texto.toLowerCase().includes(t)) : lista;
  const primerNombre = /\p{L}/u.test(p.nombre) && !p.nombre.startsWith("@") ? p.nombre.split(" ")[0] : "";

  function elegir(r: RespuestaRapida) {
    p.onElegir(r.texto.replace(/\{nombre\}/gi, primerNombre).replace(/\s+([,.!?])/g, "$1"));
  }

  function guardar() {
    if (!nueva) return;
    setError(null);
    startTransition(async () => {
      const r = await guardarRespuestaRapida(nueva.titulo, nueva.texto);
      if (!r.ok) setError(r.error);
      else {
        setLista((l) => [...l, r.respuesta].sort((a, b) => a.titulo.localeCompare(b.titulo)));
        setNueva(null);
      }
    });
  }

  function borrar(r: RespuestaRapida) {
    if (!confirm(`¿Borrar la respuesta rápida "${r.titulo}"? Se borra para todo el equipo.`)) return;
    const antes = lista;
    setLista((l) => l.filter((x) => x.id !== r.id));
    startTransition(async () => {
      const res = await borrarRespuestaRapida(r.id);
      if (res.error) {
        setLista(antes);
        setError(res.error);
      }
    });
  }

  return (
    <div className="mb-2 rounded-xl bg-white p-2 shadow-sm" role="dialog" aria-label="Respuestas rápidas">
      <div className="flex items-center gap-2">
        <p className="pl-1 text-sm font-bold text-gray-900">⚡ Respuestas rápidas</p>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar"
          aria-label="Buscar respuesta rápida"
          className="ml-auto min-h-8 w-28 rounded-full bg-gray-100 px-3 text-xs outline-none focus:ring-2 focus:ring-[#1fae53]/30"
        />
        <button type="button" onClick={p.onCerrar} aria-label="Cerrar respuestas rápidas" className="grid h-8 w-8 place-items-center rounded-full text-gray-500 hover:bg-gray-100">
          ✕
        </button>
      </div>

      <ul className="mt-1.5 max-h-56 overflow-y-auto">
        {visibles.map((r) => (
          <li key={r.id} className="group flex items-start gap-1 rounded-lg hover:bg-gray-50">
            <button type="button" onClick={() => elegir(r)} className="min-w-0 flex-1 px-2 py-1.5 text-left">
              <span className="block text-xs font-bold text-[#168a42]">{r.titulo}</span>
              <span className="line-clamp-2 block text-sm text-gray-700">{r.texto}</span>
            </button>
            <button
              type="button"
              onClick={() => borrar(r)}
              aria-label={`Borrar ${r.titulo}`}
              className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs text-gray-400 opacity-0 group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-700 focus:opacity-100 [@media(hover:none)]:opacity-60"
            >
              ✕
            </button>
          </li>
        ))}
        {visibles.length === 0 && <li className="px-2 py-3 text-center text-xs text-gray-500">{lista.length ? "Ninguna coincide." : "Aún no hay respuestas rápidas."}</li>}
      </ul>

      {nueva ? (
        <div className="mt-2 space-y-1.5 border-t border-gray-100 pt-2">
          <input
            value={nueva.titulo}
            onChange={(e) => setNueva({ ...nueva, titulo: e.target.value })}
            maxLength={40}
            placeholder="Nombre corto (ej. Horario)"
            aria-label="Nombre de la respuesta"
            className={`${claseInput} !min-h-9 !text-sm`}
          />
          <textarea
            value={nueva.texto}
            onChange={(e) => setNueva({ ...nueva, texto: e.target.value })}
            maxLength={1000}
            rows={3}
            placeholder="Texto. Usa {nombre} para poner el nombre del cliente."
            aria-label="Texto de la respuesta"
            className={`${claseInput} !text-sm`}
          />
          {error && <p className="text-xs text-rose-700">{error}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={guardando} onClick={guardar} className="min-h-9 flex-1 rounded-full bg-[#1fae53] text-sm font-bold text-white hover:bg-[#189446] disabled:opacity-60">
              {guardando ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" onClick={() => setNueva(null)} className="min-h-9 rounded-full border border-gray-300 px-4 text-sm font-semibold text-gray-700">
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <>
          {error && <p className="px-2 text-xs text-rose-700">{error}</p>}
          <button type="button" onClick={() => setNueva({ titulo: "", texto: "" })} className="mt-1 w-full rounded-lg py-1.5 text-xs font-semibold text-marca hover:bg-gray-50">
            + Nueva respuesta rápida
          </button>
        </>
      )}
    </div>
  );
}
