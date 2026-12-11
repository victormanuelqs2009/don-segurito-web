import { Bloque, BuscadorEsqueleto, Cargando, ListaEsqueleto, TituloEsqueleto } from "@/components/esqueleto";

export default function CargandoOrdenes() {
  return (
    <Cargando>
      <TituloEsqueleto conBoton />
      <BuscadorEsqueleto />
      <div className="-mx-4 mb-3 flex gap-2 overflow-hidden px-4 lg:hidden">
        {Array.from({ length: 4 }, (_, i) => (
          <Bloque key={i} className="h-9 w-28 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="lg:hidden">
        <ListaEsqueleto filas={5} />
      </div>
      <div className="hidden gap-3 lg:flex">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="w-64 shrink-0 space-y-2 rounded-2xl bg-gray-100 p-2">
            <Bloque className="h-5 w-24 rounded-full" />
            <ListaEsqueleto filas={i % 2 ? 2 : 3} lineas={1} />
          </div>
        ))}
      </div>
    </Cargando>
  );
}
