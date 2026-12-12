import Link from "next/link";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EQUIPOS, fechaLargaHoy, formatoCOP, formatoHora, rangoDeHoyBogota } from "@/lib/formato";
import type { Etapa, TipoEquipo } from "@/lib/tipos";
import { Icono } from "@/components/icono";
import { BotonNuevoLead, IconoEquipo, InsigniaEtapa, MensajeError, PuntoTecnico, Vacio } from "@/components/ui";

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
      <div className="mx-auto max-w-md">
        <Vacio texto="Pide a un administrador que te enlace como técnico. Mientras tanto no verás órdenes ni contactos." icono="usuario">
          <h1 className="order-first mb-2 text-lg font-bold text-gray-900">Tu usuario aún no está activo</h1>
        </Vacio>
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

  const nCitas = citas.data?.length ?? 0;
  const nPorCobrar = porCobrar.data?.length ?? 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Saludo con el resumen del día */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-marca to-tinta-suave p-5 text-white shadow-md">
        <div aria-hidden className="absolute -top-16 -right-12 h-48 w-48 rounded-full bg-white/10" />
        <div aria-hidden className="absolute -bottom-20 right-16 h-40 w-40 rounded-full bg-acento/20" />
        <div className="relative">
          <p className="text-sm font-medium text-white/75">{primeraMayuscula(fechaLargaHoy())}</p>
          <h1 className="text-2xl font-extrabold md:text-3xl">Hola, {usuario.nombre.split(" ")[0]} 👋</h1>
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <Resumen titulo="Citas hoy" valor={nCitas} icono="calendario" />
            <Resumen titulo="Por cobrar" valor={nPorCobrar} icono="dinero" />
            <Resumen titulo="Abiertas" valor={abiertas.count ?? 0} icono="ordenes" href="/ordenes" />
          </div>
        </div>
      </section>

      {esAdmin && <BotonNuevoLead />}

      <Seccion titulo="Citas de hoy" conteo={nCitas} vacio="No hay revisiones agendadas para hoy." icono="calendario">
        {(citas.data ?? []).map((o) => (
          <TarjetaOrden key={o.id} orden={o} extra={formatoHora(o.fecha_revision)} mostrarTecnico={esAdmin} />
        ))}
      </Seccion>

      <Seccion
        titulo="Pendientes de cobro"
        conteo={nPorCobrar}
        derecha={totalPorCobrar ? formatoCOP(totalPorCobrar) : undefined}
        vacio="No hay órdenes terminadas pendientes de cobro."
        icono="dinero"
      >
        {(porCobrar.data ?? []).map((o) => (
          <TarjetaOrden key={o.id} orden={o} extra={formatoCOP(o.total_cobrado)} mostrarTecnico={esAdmin} />
        ))}
      </Seccion>

      {(citas.error || porCobrar.error) && (
        <MensajeError error="No se pudieron cargar los datos. Revisa la conexión con Supabase." />
      )}
    </div>
  );
}

function primeraMayuscula(t: string) {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function Resumen({ titulo, valor, icono, href }: { titulo: string; valor: number; icono: string; href?: string }) {
  const contenido = (
    <>
      <Icono nombre={icono} className="mb-1.5 h-5 w-5 text-white/70" />
      <p className="text-2xl leading-none font-extrabold tabular-nums">{valor}</p>
      <p className="mt-1 text-xs font-medium text-white/75">{titulo}</p>
    </>
  );
  const clase = "block rounded-2xl bg-white/12 p-3 ring-1 ring-white/15 backdrop-blur-sm";
  return href ? (
    <Link href={href} className={`${clase} hover:bg-white/18`}>
      {contenido}
    </Link>
  ) : (
    <div className={clase}>{contenido}</div>
  );
}

function Seccion({
  titulo,
  conteo,
  derecha,
  vacio,
  icono,
  children,
}: {
  titulo: string;
  conteo: number;
  derecha?: string;
  vacio: string;
  icono: string;
  children: React.ReactNode[];
}) {
  return (
    <section>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          {titulo}
          <span className="rounded-full bg-gray-200/80 px-2 py-0.5 text-xs font-bold text-gray-600 tabular-nums">{conteo}</span>
        </h2>
        {derecha && <span className="text-sm font-bold text-gray-900 tabular-nums">{derecha}</span>}
      </div>
      {children.length ? <ul className="space-y-2.5">{children}</ul> : <Vacio texto={vacio} icono={icono} />}
    </section>
  );
}

function TarjetaOrden({ orden, extra, mostrarTecnico }: { orden: FilaOrden; extra: string; mostrarTecnico: boolean }) {
  return (
    <li>
      <Link href={`/ordenes/${orden.id}`} className="tarjeta pulsable flex items-center gap-3 p-3.5 hover:shadow-md">
        <IconoEquipo tipo={orden.tipo_equipo} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate font-bold text-gray-900">{orden.clientes?.nombre ?? "Cliente"}</p>
            <p className="shrink-0 font-bold text-gray-900 tabular-nums">{extra}</p>
          </div>
          <p className="truncate text-sm text-gray-600">
            {EQUIPOS[orden.tipo_equipo]} · {orden.equipo_o_problema}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-500">
            <InsigniaEtapa etapa={orden.etapa} />
            <span className="font-medium">#{orden.numero}</span>
            {orden.clientes?.barrio && <span>{orden.clientes.barrio}</span>}
            {mostrarTecnico && orden.tecnicos && (
              <span className="flex items-center gap-1">
                <PuntoTecnico color={orden.tecnicos.color} />
                {orden.tecnicos.nombre}
              </span>
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}
