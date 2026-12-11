export function Proximamente({ titulo, fase, descripcion }: { titulo: string; fase: number; descripcion: string }) {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-4 text-2xl font-bold text-gray-900">{titulo}</h1>
      <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center">
        <p className="mb-1 inline-block rounded-full bg-marca-claro px-3 py-1 text-xs font-semibold text-marca">Fase {fase}</p>
        <p className="mt-2 text-gray-600">{descripcion}</p>
      </div>
    </div>
  );
}
