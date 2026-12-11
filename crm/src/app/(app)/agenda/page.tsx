import type { Metadata } from "next";
import { requireUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { hoyBogota, inicioDiaIso, lunesDe, sumarDias } from "@/lib/formato";
import type { TecnicoResumen } from "@/lib/tipos";
import { Calendario, type Cita } from "./calendario";

export const metadata: Metadata = { title: "Agenda" };

const CAMPOS =
  "id, numero, etapa, tipo_equipo, equipo_o_problema, fecha_revision, tecnico_id, clientes(nombre, barrio, direccion, telefono_whatsapp), tecnicos(nombre, color)";

export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  const usuario = await requireUsuario();
  const esAdmin = usuario.rol === "admin";
  const sp = await searchParams;
  const hoy = hoyBogota();
  const dia = typeof sp.dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.dia) ? sp.dia : hoy;
  const vista = sp.vista === "dia" ? "dia" : "semana";
  const tecnico = typeof sp.tecnico === "string" ? sp.tecnico : "";

  const lunes = lunesDe(dia);
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
  const supabase = await createClient();

  let consulta = supabase
    .from("ordenes")
    .select(CAMPOS)
    .gte("fecha_revision", inicioDiaIso(lunes))
    .lt("fecha_revision", inicioDiaIso(sumarDias(lunes, 7)))
    .neq("etapa", "perdido")
    .order("fecha_revision");
  if (tecnico) consulta = consulta.eq("tecnico_id", tecnico);

  const [{ data: citas }, { data: tecnicos }, { data: porAgendar }] = await Promise.all([
    consulta.returns<Cita[]>(),
    esAdmin
      ? supabase.from("tecnicos").select("id, nombre, color, activo").eq("activo", true).order("nombre").returns<TecnicoResumen[]>()
      : Promise.resolve({ data: [] as TecnicoResumen[] }),
    esAdmin
      ? supabase
          .from("ordenes")
          .select(CAMPOS)
          .is("fecha_revision", null)
          .in("etapa", ["lead_nuevo", "revision_agendada"])
          .order("created_at")
          .returns<Cita[]>()
      : Promise.resolve({ data: [] as Cita[] }),
  ]);

  return (
    <Calendario
      dias={dias}
      dia={dia}
      hoy={hoy}
      vista={vista}
      citas={citas ?? []}
      porAgendar={porAgendar ?? []}
      tecnicos={tecnicos ?? []}
      tecnicoFiltro={tecnico}
      esAdmin={esAdmin}
    />
  );
}
