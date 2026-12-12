import { BuscadorEsqueleto, Cargando, ListaEsqueleto, TituloEsqueleto } from "@/components/esqueleto";

export default function CargandoWhatsApp() {
  return (
    <Cargando className="mx-auto max-w-2xl">
      <TituloEsqueleto />
      <BuscadorEsqueleto />
      <ListaEsqueleto filas={8} lineas={1} />
    </Cargando>
  );
}
