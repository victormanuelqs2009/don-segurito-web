import { Bloque, Cargando } from "@/components/esqueleto";

export default function CargandoAgenda() {
  return (
    <Cargando>
      <div className="mb-4 flex items-center justify-between gap-3">
        <Bloque className="h-8 w-32" />
        <Bloque className="h-10 w-40 rounded-xl" />
      </div>
      <Bloque className="mb-4 h-12 w-full rounded-2xl" />
      <div className="grid grid-cols-7 gap-1.5 md:hidden">
        {Array.from({ length: 7 }, (_, i) => (
          <Bloque key={i} className="h-16 rounded-xl" />
        ))}
      </div>
      <div className="mt-4 space-y-2.5 md:hidden">
        {Array.from({ length: 4 }, (_, i) => (
          <Bloque key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
      <div className="hidden grid-cols-7 gap-2 md:grid">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Bloque className="h-10 rounded-xl" />
            <Bloque className={`rounded-xl ${i % 3 ? "h-24" : "h-40"}`} />
          </div>
        ))}
      </div>
    </Cargando>
  );
}
