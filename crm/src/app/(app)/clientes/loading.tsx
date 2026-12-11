import { BuscadorEsqueleto, Cargando, ListaEsqueleto, TituloEsqueleto } from "@/components/esqueleto";

export default function CargandoClientes() {
  return (
    <Cargando className="mx-auto max-w-2xl">
      <TituloEsqueleto conBoton />
      <BuscadorEsqueleto />
      <ListaEsqueleto filas={7} lineas={1} />
    </Cargando>
  );
}
