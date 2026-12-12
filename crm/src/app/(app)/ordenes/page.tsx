import type { Metadata } from "next";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CAMPOS_ORDEN_LISTA, type OrdenLista } from "@/lib/consultas";
import type { TecnicoResumen } from "@/lib/tipos";
import { BotonNuevoLead, CampoBuscar, EncabezadoPagina, MensajeError, claseBoton, claseInput } from "@/components/ui";
import { TableroOrdenes } from "./tablero";

export const metadata: Metadata = { title: "Órdenes" };

export default async function OrdenesPage({ searchParams }: PageProps<"/ordenes">) {
  const usuario = await requireUsuario();
  const esAdmin = usuario.rol === "admin";
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const tecnico = typeof sp.tecnico === "string" ? sp.tecnico : "";
  const verCerradas = sp.cerradas === "1";

  const supabase = await createClient();
  let consulta = supabase.from("ordenes").select(CAMPOS_ORDEN_LISTA).order("updated_at", { ascending: false }).limit(500);
  if (tecnico === "sin") consulta = consulta.is("tecnico_id", null);
  else if (tecnico) consulta = consulta.eq("tecnico_id", tecnico);
  if (!verCerradas) {
    // Cerradas: solo las de los últimos 30 días para no llenar el tablero.
    const hace30 = haceDias(30);
    consulta = consulta.or(`etapa.not.in.(cobrado,perdido),updated_at.gte.${hace30}`);
  }
  const [{ data, error }, { data: tecnicos }] = await Promise.all([
    consulta.returns<OrdenLista[]>(),
    esAdmin
      ? supabase.from("tecnicos").select("id, nombre, color, activo").order("nombre").returns<TecnicoResumen[]>()
      : Promise.resolve({ data: [] as TecnicoResumen[] }),
  ]);

  let ordenes = data ?? [];
  if (q) {
    const t = q.toLowerCase();
    const digitos = q.replace(/\D/g, "");
    ordenes = ordenes.filter(
      (o) =>
        o.clientes?.nombre.toLowerCase().includes(t) ||
        o.equipo_o_problema.toLowerCase().includes(t) ||
        String(o.numero) === q.replace("#", "") ||
        (digitos.length >= 4 && o.clientes?.telefono_whatsapp.includes(digitos)),
    );
  }

  return (
    <div>
      <EncabezadoPagina
        titulo={esAdmin ? "Órdenes" : "Mis órdenes"}
        subtitulo={`${ordenes.length} ${ordenes.length === 1 ? "orden" : "órdenes"}${q ? ` para “${q}”` : ""}`}
        accion={esAdmin ? <BotonNuevoLead compacto /> : undefined}
      />

      <form className="mb-4 space-y-2" role="search">
        <div className="flex gap-2">
          <CampoBuscar defaultValue={q} placeholder="Buscar cliente, teléfono o #" className="flex-1" />
          <button className={`${claseBoton} shrink-0`}>Buscar</button>
        </div>
        <details className="group" open={Boolean(tecnico) || verCerradas}>
          <summary className="flex min-h-10 w-fit cursor-pointer list-none items-center gap-1 text-sm font-semibold text-gray-600 select-none">
            Filtros{(tecnico ? 1 : 0) + (verCerradas ? 1 : 0) > 0 ? ` (${(tecnico ? 1 : 0) + (verCerradas ? 1 : 0)})` : ""}
          </summary>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {esAdmin && (
              <select name="tecnico" defaultValue={tecnico} aria-label="Técnico" className={`${claseInput} min-w-0 flex-1 sm:w-auto sm:flex-none`}>
                <option value="">Todos los técnicos</option>
                <option value="sin">Sin asignar</option>
                {(tecnicos ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            )}
            <label className="flex min-h-12 items-center gap-2 rounded-xl px-1 text-sm font-medium text-gray-600">
              <input type="checkbox" name="cerradas" value="1" defaultChecked={verCerradas} className="h-5 w-5 rounded" />
              Ver cerradas antiguas
            </label>
          </div>
        </details>
      </form>

      {error && (
        <div className="mb-3">
          <MensajeError error="No se pudieron cargar las órdenes." />
        </div>
      )}
      <TableroOrdenes ordenes={ordenes} esAdmin={esAdmin} />
    </div>
  );
}

function haceDias(dias: number) {
  return new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();
}
