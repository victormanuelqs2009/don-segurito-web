import type { Metadata } from "next";
import Link from "next/link";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CAMPOS_ORDEN_LISTA, type OrdenLista } from "@/lib/consultas";
import type { TecnicoResumen } from "@/lib/tipos";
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
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900">{esAdmin ? "Órdenes" : "Mis órdenes"}</h1>
        {esAdmin && (
          <Link href="/leads/nuevo" className="rounded-xl bg-acento px-4 py-2 text-sm font-bold text-white shadow-sm">
            + Nuevo lead
          </Link>
        )}
      </div>

      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar cliente, teléfono, equipo o #"
          className="w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-base sm:w-auto sm:flex-1"
        />
        {esAdmin && (
          <select name="tecnico" defaultValue={tecnico} className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-base">
            <option value="">Todos los técnicos</option>
            <option value="sin">Sin asignar</option>
            {(tecnicos ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-2 px-1 text-sm text-gray-600">
          <input type="checkbox" name="cerradas" value="1" defaultChecked={verCerradas} className="h-4 w-4" />
          Ver cerradas antiguas
        </label>
        <button className="rounded-xl bg-marca px-4 py-2.5 font-semibold text-white">Buscar</button>
      </form>

      {error && <p className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">No se pudieron cargar las órdenes.</p>}
      <TableroOrdenes ordenes={ordenes} esAdmin={esAdmin} />
    </div>
  );
}

function haceDias(dias: number) {
  return new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();
}
