import { Bloque, Cargando } from "@/components/esqueleto";

export default function CargandoCampanas() {
  return (
    <Cargando className="mx-auto max-w-6xl space-y-4">
      <div className="-mx-4 -mt-5 space-y-3 bg-tinta px-4 pt-5 pb-8 md:-mx-8 md:-mt-8 md:px-8 md:pt-8">
        <Bloque className="h-3 w-24 opacity-30" />
        <Bloque className="h-7 w-40 opacity-30" />
        <div className="flex gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Bloque key={i} className="h-9 w-20 rounded-full opacity-30" />
          ))}
        </div>
      </div>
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
        <Bloque className="h-4 w-32" />
        <Bloque className="h-40 w-full" />
        <Bloque className="h-32 w-full" />
        <Bloque className="h-32 w-full" />
      </div>
    </Cargando>
  );
}
