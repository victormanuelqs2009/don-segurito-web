import { Bloque, Cargando, TituloEsqueleto } from "@/components/esqueleto";

export default function CargandoComisiones() {
  return (
    <Cargando className="mx-auto max-w-5xl space-y-4">
      <TituloEsqueleto />
      <Bloque className="h-14 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="tarjeta space-y-2 p-4">
            <Bloque className="h-3 w-16" />
            <Bloque className="h-7 w-28" />
            <Bloque className="h-3 w-20" />
          </div>
        ))}
      </div>
      <div className="tarjeta space-y-3 p-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex justify-between">
            <Bloque className="h-4 w-1/3" />
            <Bloque className="h-4 w-20" />
          </div>
        ))}
      </div>
    </Cargando>
  );
}
