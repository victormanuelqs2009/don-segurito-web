import type { Metadata } from "next";
import Link from "next/link";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatoTelefono } from "@/lib/formato";

export const metadata: Metadata = { title: "Clientes" };

type FilaCliente = {
  id: string;
  nombre: string;
  telefono_whatsapp: string;
  barrio: string | null;
  campanas: { nombre: string } | null;
  ordenes: { count: number }[];
};

export default async function ClientesPage({ searchParams }: PageProps<"/clientes">) {
  const usuario = await requireUsuario();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const supabase = await createClient();

  let consulta = supabase
    .from("clientes")
    .select("id, nombre, telefono_whatsapp, barrio, campanas(nombre), ordenes(count)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (q) {
    const digitos = q.replace(/\D/g, "");
    const texto = q.replace(/[,()%*]/g, " ");
    consulta = digitos.length >= 4
      ? consulta.ilike("telefono_whatsapp", `%${digitos}%`)
      : consulta.or(`nombre.ilike.%${texto}%,barrio.ilike.%${texto}%`);
  }
  const { data: clientes } = await consulta.returns<FilaCliente[]>();

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Clientes</h1>
        {usuario.rol === "admin" && (
          <Link href="/leads/nuevo" className="rounded-xl bg-acento px-4 py-2 text-sm font-bold text-white shadow-sm">
            + Nuevo lead
          </Link>
        )}
      </div>
      <form className="mb-4 flex gap-2" role="search">
        <input
          name="q"
          defaultValue={q}
          placeholder="Nombre, teléfono o barrio"
          className="min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-base"
        />
        <button className="rounded-xl bg-marca px-4 py-2.5 font-semibold text-white">Buscar</button>
      </form>
      {clientes?.length ? (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-sm">
          {clientes.map((c) => (
            <li key={c.id}>
              <Link href={`/clientes/${c.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-gray-50">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-gray-900">{c.nombre}</p>
                  <p className="truncate text-sm text-gray-500">
                    {formatoTelefono(c.telefono_whatsapp)}
                    {c.barrio ? ` · ${c.barrio}` : ""}
                    {usuario.rol === "admin" && c.campanas ? ` · ${c.campanas.nombre}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-gray-400">
                  {c.ordenes?.[0]?.count ?? 0} orden{(c.ordenes?.[0]?.count ?? 0) === 1 ? "" : "es"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">
          {q ? "No hay clientes que coincidan." : "Aún no hay clientes."}
        </p>
      )}
    </div>
  );
}
