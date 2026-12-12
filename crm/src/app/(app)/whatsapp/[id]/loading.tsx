import { Bloque, Cargando } from "@/components/esqueleto";

export default function CargandoChat() {
  return (
    <Cargando className="chat-alto flex flex-col bg-[#efeae2]">
      <div className="flex h-16 items-center gap-3 border-b border-gray-200 bg-white px-4">
        <Bloque className="h-10 w-10 rounded-full" />
        <div className="flex-1 space-y-2">
          <Bloque className="h-4 w-40" />
          <Bloque className="h-3 w-24" />
        </div>
      </div>
      <div className="flex-1 space-y-3 p-4">
        <Bloque className="h-12 w-2/3 rounded-2xl" />
        <Bloque className="ml-auto h-12 w-1/2 rounded-2xl" />
        <Bloque className="h-16 w-3/5 rounded-2xl" />
      </div>
      <div className="h-16 border-t border-gray-200 bg-[#f0f2f5]" />
    </Cargando>
  );
}
