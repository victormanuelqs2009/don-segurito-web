import { Cargando, ListaEsqueleto, TituloEsqueleto } from "@/components/esqueleto";

export default function CargandoPagina() {
  return (
    <Cargando className="mx-auto max-w-3xl">
      <TituloEsqueleto />
      <ListaEsqueleto filas={4} />
    </Cargando>
  );
}
