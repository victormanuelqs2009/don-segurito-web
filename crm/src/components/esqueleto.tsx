/**
 * Bloques grises animados que se muestran al instante mientras la página
 * trae los datos de Supabase (ver los archivos loading.tsx).
 */
export function Bloque({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`esqueleto rounded-lg ${className}`} />;
}

/** Contenedor accesible: los lectores de pantalla dicen "Cargando…". */
export function Cargando({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">Cargando…</span>
      {children}
    </div>
  );
}

export function TituloEsqueleto({ conBoton }: { conBoton?: boolean }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-3">
      <Bloque className="h-8 w-40" />
      {conBoton && <Bloque className="h-10 w-32 rounded-xl" />}
    </div>
  );
}

export function TarjetaEsqueleto({ lineas = 2 }: { lineas?: number }) {
  return (
    <div className="tarjeta p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 space-y-2">
          <Bloque className="h-4 w-1/2" />
          {Array.from({ length: lineas }, (_, i) => (
            <Bloque key={i} className={`h-3 ${i % 2 ? "w-1/3" : "w-3/4"}`} />
          ))}
        </div>
        <Bloque className="h-5 w-20 rounded-full" />
      </div>
    </div>
  );
}

export function ListaEsqueleto({ filas = 5, lineas = 2 }: { filas?: number; lineas?: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: filas }, (_, i) => (
        <TarjetaEsqueleto key={i} lineas={lineas} />
      ))}
    </div>
  );
}

export function BuscadorEsqueleto() {
  return <Bloque className="mb-4 h-12 w-full rounded-xl" />;
}
