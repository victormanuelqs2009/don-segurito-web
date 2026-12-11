import { Bloque, Cargando } from "@/components/esqueleto";

export default function CargandoCliente() {
  return (
    <Cargando className="mx-auto max-w-3xl space-y-4">
      <Bloque className="h-4 w-24" />
      <div className="space-y-2">
        <Bloque className="h-7 w-2/3" />
        <Bloque className="h-4 w-1/3" />
      </div>
      <div className="tarjeta space-y-3 p-4">
        <Bloque className="h-4 w-1/2" />
        <Bloque className="h-4 w-3/4" />
        <Bloque className="h-12 w-full rounded-xl" />
      </div>
      <div className="tarjeta space-y-3 p-4">
        <Bloque className="h-4 w-1/3" />
        <Bloque className="h-12 w-full rounded-xl" />
        <Bloque className="h-12 w-full rounded-xl" />
      </div>
    </Cargando>
  );
}
