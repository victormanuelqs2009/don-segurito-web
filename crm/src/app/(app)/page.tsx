import Link from "next/link";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EQUIPOS, etapaInfo, fechaLargaHoy, formatoCOP, formatoHora, rangoDeHoyBogota } from "@/lib/formato";
import type { Etapa, TipoEquipo } from "@/lib/tipos";

type FilaOrden = {
  id: string;
  numero: number;
  etapa: Etapa;
  tipo_equipo: TipoEquipo;
  equipo_o_problema: string;
  fecha_revision: string | null;
  total_cobrado: number;
  clientes: { nombre: string; barrio: string | null } | null;
  tecnicos: { nombre: string; color: string } | null;
};

const CAMPOS =
  "id, numero, etapa, tipo_equipo, equipo_o_problema, fecha_revision, total_cobrado, clientes(nombre, barrio), tecnicos(nombre, color)";

export default async function InicioPage() {
  const usuario = await requireUsuario();
  const esAdmin = usuario.rol === "admin";

  if (!esAdmin && !usuario.tecnicoId) {
    return (
      <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
        <h1 className="mb-2 text-lg font-bold">Tu usuario aún no está activo</h1>
        <p className="text-gray-600">
          Pide a un administrador que te enlace como técnico. Mientras tanto no verás órdenes ni clientes.
        </p>
      </div>
    );
  }

  const supabase = await createClient();
  const hoy = rangoDeHoyBogota();

  // RLS se encarga de que un técnico solo reciba SUS órdenes.
  const [citas, porCobrar, abiertas] = await Promise.all([
    supabase
      .from("ordenes")
      .select(CAMPOS)
      .gte("fecha_revision", hoy.inicio)
      .lt("fecha_revision", hoy.fin)
      .not("etapa", "in", "(cobrado,perdido)")
      .order("fecha_revision")
      .returns<FilaOrden[]>(),
    supabase.from("ordenes").select(CAMPOS).eq("etapa", "terminado").order("updated_at").returns<FilaOrden[]>(),
    supabase.from("ordenes").select("id", { count: "exact", head: true }).not("etapa", "in", "(cobrado,perdido)"),
  ]);

  const totalPorCobrar = (porCobrar.data ?? []).reduce((s, o) => s + o.total_cobrado, 0);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-sm text-gray-500">{primeraMayuscula(fechaLargaHoy())}</p>
        <h1 className="text-2xl font-bold text-gray-900">Hola, {usuario.nombre.split(" ")[0]}</h1>
      </div>

      {esAdmin && (
        <Link
          href="/leads/nuevo"
          className="flex items-center justify-center gap-2 rounded-2xl bg-acento px-4 py-4 text-lg font-bold text-white shadow-md active:opacity-90"
        >
          <span className="text-2xl leading-none">+</span> Nuevo lead
        </Link>
      )}

      <div className="grid grid-cols-3 gap-3">
        <Resumen titulo="Citas hoy" valor={String(citas.data?.length ?? 0)} />
        <Resumen titulo="Por cobrar" valor={String(porCobrar.data?.length ?? 0)} />
        <Resumen titulo="Abiertas" valor={String(abiertas.count ?? 0)} />
      </div>

      <Seccion titulo="Citas de hoy" vacio="No hay revisiones agendadas para hoy.">
        {(citas.data ?? []).map((o) => (
          <TarjetaOrden key={o.id} orden={o} extra={formatoHora(o.fecha_revision)} mostrarTecnico={esAdmin} />
        ))}
      </Seccion>

      <Seccion
        titulo={`Pendientes de cobro${totalPorCobrar ? ` · ${formatoCOP(totalPorCobrar)}` : ""}`}
        vacio="No hay órdenes terminadas pendientes de cobro."
      >
        {(porCobrar.data ?? []).map((o) => (
          <TarjetaOrden key={o.id} orden={o} extra={formatoCOP(o.total_cobrado)} mostrarTecnico={esAdmin} />
        ))}
      </Seccion>

      {(citas.error || porCobrar.error) && (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          No se pudieron cargar los datos. Revisa la conexión con Supabase.
        </p>
      )}
    </div>
  );
}

function primeraMayuscula(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function Resumen({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="rounded-2xl bg-white p-3 text-center shadow-sm">
      <p className="text-2xl font-bold text-marca">{valor}</p>
      <p className="text-xs text-gray-500">{titulo}</p>
    </div>
  );
}

function Seccion({ titulo, vacio, children }: { titulo: string; vacio: string; children: React.ReactNode[] }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-gray-500">{titulo}</h2>
      {children.length ? (
        <ul className="space-y-2">{children}</ul>
      ) : (
        <p className="rounded-2xl bg-white p-4 text-sm text-gray-500 shadow-sm">{vacio}</p>
      )}
    </section>
  );
}

function TarjetaOrden({ orden, extra, mostrarTecnico }: { orden: FilaOrden; extra: string; mostrarTecnico: boolean }) {
  const etapa = etapaInfo(orden.etapa);
  return (
    <li>
      <Link href={`/ordenes/${orden.id}`} className="block rounded-2xl bg-white p-4 shadow-sm active:bg-gray-50">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{orden.clientes?.nombre ?? "Cliente"}</p>
          <p className="truncate text-sm text-gray-600">
            {EQUIPOS[orden.tipo_equipo]} · {orden.equipo_o_problema}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            #{orden.numero}
            {orden.clientes?.barrio ? ` · ${orden.clientes.barrio}` : ""}
            {mostrarTecnico && orden.tecnicos ? (
              <>
                {" · "}
                <span className="inline-block h-2 w-2 rounded-full align-middle" style={{ background: orden.tecnicos.color }} />{" "}
                {orden.tecnicos.nombre}
              </>
            ) : null}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold text-gray-900">{extra}</p>
          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${etapa.color}`}>{etapa.nombre}</span>
        </div>
      </div>
      </Link>
    </li>
  );
}
