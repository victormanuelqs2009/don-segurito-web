"use client";

import { useEffect, useState, type ReactNode } from "react";

export type Pestana = { id: string; titulo: string; nota?: string; contenido: ReactNode };

/** Enlaces viejos dentro de la orden (#cobro, #perdida…) abren su pestaña. */
const ALIAS: Record<string, string> = { cobro: "pagos", "orden-servicio": "pagos", perdida: "detalles" };

/**
 * Pestañas de la orden. Todas quedan montadas (solo se esconden), así lo que
 * se esté escribiendo en un formulario no se pierde al cambiar de pestaña.
 */
export function PestanasOrden({ pestanas, inicial }: { pestanas: Pestana[]; inicial: string }) {
  const [activa, setActiva] = useState(inicial);

  useEffect(() => {
    const leer = () => {
      const h = decodeURIComponent(window.location.hash.slice(1));
      const id = ALIAS[h] ?? h;
      if (pestanas.some((p) => p.id === id)) setActiva(id);
    };
    leer();
    window.addEventListener("hashchange", leer);
    return () => window.removeEventListener("hashchange", leer);
  }, [pestanas]);

  function elegir(id: string) {
    setActiva(id);
    history.replaceState(null, "", `#${id}`);
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label="Secciones de la orden"
        className="sticky top-14 z-20 -mx-4 mb-4 border-b border-gray-200 bg-fondo/95 px-4 backdrop-blur md:top-0 md:mx-0 md:rounded-xl md:border md:bg-white md:px-1"
      >
        <div className="flex gap-1">
          {pestanas.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              id={`tab-${p.id}`}
              aria-selected={activa === p.id}
              aria-controls={`panel-${p.id}`}
              onClick={() => elegir(p.id)}
              className={`relative flex min-h-12 flex-1 flex-col items-center justify-center px-2 text-sm font-semibold transition-colors ${
                activa === p.id ? "text-marca" : "text-gray-500"
              }`}
            >
              <span>{p.titulo}</span>
              {p.nota && <span className={`text-[11px] font-medium ${activa === p.id ? "text-marca/80" : "text-gray-400"}`}>{p.nota}</span>}
              {activa === p.id && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-marca" />}
            </button>
          ))}
        </div>
      </div>
      {pestanas.map((p) => (
        <div key={p.id} role="tabpanel" id={`panel-${p.id}`} aria-labelledby={`tab-${p.id}`} hidden={activa !== p.id} className="space-y-4">
          {p.contenido}
        </div>
      ))}
    </div>
  );
}
