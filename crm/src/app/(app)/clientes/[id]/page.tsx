import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EQUIPOS, formatoCOP, formatoFechaHora, formatoTelefono } from "@/lib/formato";
import type { Campana, Cliente, Etapa, TipoEquipo } from "@/lib/tipos";
import { BotonWhatsApp, InsigniaEtapa, Tarjeta, Volver, Avatar } from "@/components/ui";
import { FormCliente, FormNuevaOrden } from "./formularios";

export const metadata: Metadata = { title: "Contacto" };

type OrdenHistorial = {
  id: string;
  numero: number;
  etapa: Etapa;
  tipo_equipo: TipoEquipo;
  equipo_o_problema: string;
  total_cobrado: number;
  created_at: string;
  tecnicos: { nombre: string } | null;
};

export default async function ClientePage({ params }: PageProps<"/clientes/[id]">) {
  const usuario = await requireUsuario();
  const esAdmin = usuario.rol === "admin";
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: cliente }, { data: ordenes }, { data: campanas }] = await Promise.all([
    supabase
      .from("clientes")
      .select("*, campanas(nombre)")
      .eq("id", id)
      .maybeSingle<Cliente & { created_at: string; campanas: { nombre: string } | null }>(),
    supabase
      .from("ordenes")
      .select("id, numero, etapa, tipo_equipo, equipo_o_problema, total_cobrado, created_at, tecnicos(nombre)")
      .eq("cliente_id", id)
      .order("created_at", { ascending: false })
      .returns<OrdenHistorial[]>(),
    esAdmin
      ? supabase.from("campanas").select("id, nombre, plataforma, mensaje_whatsapp, activa").order("nombre").returns<Campana[]>()
      : Promise.resolve({ data: [] as Campana[] }),
  ]);
  if (!cliente) notFound();

  const nombreCorto = cliente.nombre.split(" ")[0];
  const totalHistorico = (ordenes ?? []).filter((o) => o.etapa === "cobrado").reduce((s, o) => s + o.total_cobrado, 0);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Volver href="/clientes" texto="Contactos" />
      <div className="flex items-start gap-4">
        <Avatar nombre={cliente.nombre} className="h-14 w-14 text-lg" />
        <div className="min-w-0">
        <h1 className="text-2xl font-extrabold text-gray-900">{cliente.nombre}</h1>
        <p className="text-gray-600">{formatoTelefono(cliente.telefono_whatsapp)}</p>
        {(cliente.direccion || cliente.barrio) && (
          <p className="text-sm text-gray-500">{[cliente.direccion, cliente.barrio].filter(Boolean).join(" · ")}</p>
        )}
        {esAdmin && cliente.campanas && <p className="text-sm text-gray-500">Llegó por: {cliente.campanas.nombre}</p>}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <BotonWhatsApp telefono={cliente.telefono_whatsapp} grande />
        <BotonWhatsApp
          telefono={cliente.telefono_whatsapp}
          mensaje={`Hola ${nombreCorto}, te escribimos de Don Segurito Servicio Técnico. `}
          texto="WhatsApp con saludo"
          grande
        />
      </div>

      {cliente.notas && (
        <Tarjeta titulo="Notas">
          <p className="whitespace-pre-line text-sm text-gray-700">{cliente.notas}</p>
        </Tarjeta>
      )}

      <Tarjeta titulo={`Historial (${ordenes?.length ?? 0})`} accion={esAdmin && totalHistorico ? <span className="text-sm text-gray-500">Cobrado: {formatoCOP(totalHistorico)}</span> : null}>
        {ordenes?.length ? (
          <ul className="divide-y divide-gray-100">
            {ordenes.map((o) => (
              <li key={o.id}>
                <Link href={`/ordenes/${o.id}`} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gray-900">
                      {EQUIPOS[o.tipo_equipo]} · {o.equipo_o_problema}
                    </p>
                    <p className="text-xs text-gray-500">
                      #{o.numero} · {formatoFechaHora(o.created_at)}
                      {o.tecnicos ? ` · ${o.tecnicos.nombre}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <InsigniaEtapa etapa={o.etapa} />
                    {o.total_cobrado > 0 && <p className="mt-0.5 text-xs text-gray-600">{formatoCOP(o.total_cobrado)}</p>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-500">Sin órdenes.</p>
        )}
      </Tarjeta>

      {esAdmin && (
        <>
          <Tarjeta titulo="Nueva orden para este contacto">
            <FormNuevaOrden clienteId={cliente.id} campanaId={cliente.campana_id} campanas={(campanas ?? []).filter((c) => c.activa)} />
          </Tarjeta>
          <details className="tarjeta p-4">
            <summary className="cursor-pointer text-sm font-semibold uppercase tracking-wide text-gray-500">Editar datos</summary>
            <div className="mt-3">
              <FormCliente cliente={cliente} campanas={campanas ?? []} />
            </div>
          </details>
        </>
      )}
    </div>
  );
}
