import { Bloque, Cargando } from "@/components/esqueleto";

export default function CargandoChat() {
  return (
    <Cargando className="mx-auto max-w-3xl space-y-3">
      <Bloque className="h-6 w-20" />
      <Bloque className="h-20 w-full rounded-2xl" />
      <Bloque className="h-96 w-full rounded-2xl" />
    </Cargando>
  );
}
