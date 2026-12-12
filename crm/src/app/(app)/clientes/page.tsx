import type { Metadata } from "next";
import Link from "next/link";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatoTelefono } from "@/lib/formato";
import { Icono } from "@/components/icono";
import { Avatar, BotonNuevoLead, CampoBuscar, EncabezadoPagina, Vacio, claseBoton } from "@/components/ui";

export const metadata: Metadata = { title: "Contactos" };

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

  const esAdmin = usuario.rol === "admin";
  const lista = clientes ?? [];

  return (
    <div className="mx-auto max-w-2xl">
      <EncabezadoPagina
        titulo="Contactos"
        subtitulo={q ? `${lista.length} resultado${lista.length === 1 ? "" : "s"} para “${q}”` : `${lista.length} más recientes`}
        accion={esAdmin ? <BotonNuevoLead compacto /> : undefined}
      />
      <form className="mb-4 flex gap-2" role="search">
        <CampoBuscar defaultValue={q} placeholder="Nombre, teléfono o barrio" className="flex-1" />
        <button className={claseBoton}>Buscar</button>
      </form>
      {lista.length ? (
        <ul className="tarjeta divide-y divide-gray-100 overflow-hidden">
          {lista.map((c) => {
            const n = c.ordenes?.[0]?.count ?? 0;
            return (
              <li key={c.id}>
                <Link href={`/clientes/${c.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-gray-50 active:bg-gray-100">
                  <Avatar nombre={c.nombre} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-gray-900">{c.nombre}</p>
                    <p className="truncate text-sm text-gray-500">
                      {formatoTelefono(c.telefono_whatsapp)}
                      {c.barrio ? ` · ${c.barrio}` : ""}
                      {esAdmin && c.campanas ? ` · ${c.campanas.nombre}` : ""}
                    </p>
                  </div>
                  <span
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600 tabular-nums"
                    aria-label={`${n} orden${n === 1 ? "" : "es"}`}
                  >
                    <Icono nombre="ordenes" className="h-3.5 w-3.5" />
                    {n}
                  </span>
                  <Icono nombre="derecha" className="h-4 w-4 shrink-0 text-gray-400" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vacio texto={q ? "No hay clientes que coincidan." : "Aún no hay clientes."} icono="clientes" />
      )}
    </div>
  );
}
