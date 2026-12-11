"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  aInputFechaHora,
  deInputFechaHora,
  diaBogota,
  EQUIPOS,
  formatoHora,
  moverADia,
  nombreDia,
  sumarDias,
} from "@/lib/formato";
import type { Etapa, TecnicoResumen, TipoEquipo } from "@/lib/tipos";
import { claseBoton, claseBotonSecundario, claseInput, InsigniaEtapa, MensajeError } from "@/components/ui";
import { reprogramarCita } from "../ordenes/actions";

export type Cita = {
  id: string;
  numero: number;
  etapa: Etapa;
  tipo_equipo: TipoEquipo;
  equipo_o_problema: string;
  fecha_revision: string | null;
  tecnico_id: string | null;
  clientes: { nombre: string; barrio: string | null; direccion: string | null; telefono_whatsapp: string } | null;
  tecnicos: { nombre: string; color: string } | null;
};

type Props = {
  dias: string[];
  dia: string;
  hoy: string;
  vista: "semana" | "dia";
  citas: Cita[];
  porAgendar: Cita[];
  tecnicos: TecnicoResumen[];
  tecnicoFiltro: string;
  esAdmin: boolean;
};

const GRIS = "#9ca3af";

function TarjetaCita({ c, esAdmin, onEditar, compacta }: { c: Cita; esAdmin: boolean; onEditar: (c: Cita) => void; compacta?: boolean }) {
  const color = c.tecnicos?.color ?? GRIS;
  return (
    <div
      draggable={esAdmin}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", c.id)}
      className="rounded-xl border-l-4 bg-white p-3 shadow-sm"
      style={{ borderLeftColor: color }}
    >
      <Link href={`/ordenes/${c.id}`} className="block">
        <p className="text-xs font-semibold" style={{ color }}>
          {c.fecha_revision ? formatoHora(c.fecha_revision) : "Sin hora"}
          {c.tecnicos ? ` · ${c.tecnicos.nombre}` : " · Sin técnico"}
        </p>
        <p className="truncate font-semibold text-gray-900">{c.clientes?.nombre}</p>
        <p className={`text-xs text-gray-600 ${compacta ? "truncate" : ""}`}>
          {EQUIPOS[c.tipo_equipo]} · {c.equipo_o_problema}
        </p>
        {!compacta && (c.clientes?.direccion || c.clientes?.barrio) && (
          <p className="text-xs text-gray-500">{[c.clientes?.direccion, c.clientes?.barrio].filter(Boolean).join(" · ")}</p>
        )}
      </Link>
      <div className="mt-1 flex items-center justify-between gap-2">
        <InsigniaEtapa etapa={c.etapa} />
        {esAdmin && (
          <button
            type="button"
            onClick={() => onEditar(c)}
            className="-my-1 -mr-1.5 min-h-9 rounded-lg px-2.5 text-xs font-bold text-marca hover:bg-marca-claro"
          >
            Mover
          </button>
        )}
      </div>
    </div>
  );
}

export function Calendario({ dias, dia, hoy, vista, citas, porAgendar, tecnicos, tecnicoFiltro, esAdmin }: Props) {
  const router = useRouter();
  const [editando, setEditando] = useState<Cita | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();

  function url(cambios: Record<string, string>) {
    const p = new URLSearchParams({ dia, vista, ...(tecnicoFiltro ? { tecnico: tecnicoFiltro } : {}), ...cambios });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/agenda?${p.toString()}`;
  }

  const delDia = (d: string) => citas.filter((c) => c.fecha_revision && diaBogota(c.fecha_revision) === d);

  function soltar(d: string, id: string) {
    const c = citas.find((x) => x.id === id) ?? porAgendar.find((x) => x.id === id);
    if (!c) return;
    const nueva = c.fecha_revision ? moverADia(c.fecha_revision, d) : deInputFechaHora(`${d}T09:00`);
    if (c.fecha_revision && diaBogota(c.fecha_revision) === d) return;
    setError(null);
    startTransition(async () => {
      const r = await reprogramarCita(c.id, nueva);
      if (r.error) setError(r.error);
      router.refresh();
    });
  }

  const paso = vista === "dia" ? 1 : 7;
  const titulo =
    vista === "dia"
      ? nombreDia(dia, "largo")
      : `${nombreDia(dias[0])} – ${nombreDia(dias[6])}`;

  return (
    <div className={pendiente ? "opacity-80" : ""}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-gray-900">{esAdmin ? "Agenda" : "Mi agenda"}</h1>
        <div className="flex rounded-xl bg-white p-1 shadow-sm">
          {(["dia", "semana"] as const).map((v) => (
            <Link
              key={v}
              href={url({ vista: v })}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium ${vista === v ? "bg-marca text-white" : "text-gray-600"}`}
            >
              {v === "dia" ? "Día" : "Semana"}
            </Link>
          ))}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Link href={url({ dia: sumarDias(dia, -paso) })} className="rounded-lg bg-white px-3 py-2 shadow-sm" aria-label="Anterior">
          ‹
        </Link>
        <Link href={url({ dia: hoy })} className="rounded-lg bg-white px-3 py-2 text-sm font-medium shadow-sm">
          Hoy
        </Link>
        <Link href={url({ dia: sumarDias(dia, paso) })} className="rounded-lg bg-white px-3 py-2 shadow-sm" aria-label="Siguiente">
          ›
        </Link>
        <span className="ml-1 font-semibold capitalize text-gray-800">{titulo}</span>
        {esAdmin && (
          <select
            value={tecnicoFiltro}
            onChange={(e) => router.push(url({ tecnico: e.target.value }))}
            className="ml-auto rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
            aria-label="Filtrar por técnico"
          >
            <option value="">Todos los técnicos</option>
            {tecnicos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
        )}
      </div>

      {esAdmin && tecnicos.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-3 text-xs text-gray-600">
          {tecnicos.map((t) => (
            <span key={t.id} className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} /> {t.nombre}
            </span>
          ))}
        </div>
      )}

      <MensajeError error={error} />

      {vista === "semana" ? (
        <>
          {/* Celular: tira de días + lista del día elegido */}
          <div className="md:hidden">
            <div className="mb-3 grid grid-cols-7 gap-1">
              {dias.map((d) => {
                const n = delDia(d).length;
                return (
                  <Link
                    key={d}
                    href={url({ dia: d })}
                    className={`rounded-lg py-1.5 text-center text-xs ${d === dia ? "bg-marca text-white" : d === hoy ? "bg-marca-claro text-marca" : "bg-white text-gray-600"}`}
                  >
                    <span className="block capitalize">{nombreDia(d).split(" ")[0].replace(".", "")}</span>
                    <span className="block text-base font-bold">{Number(d.slice(8))}</span>
                    <span className="block h-3">{n ? "•".repeat(Math.min(n, 3)) : ""}</span>
                  </Link>
                );
              })}
            </div>
            <ListaDia citas={delDia(dia)} esAdmin={esAdmin} onEditar={setEditando} />
          </div>
          {/* Computador: 7 columnas; arrastra una cita a otro día */}
          <div className="hidden gap-2 md:grid md:grid-cols-7">
            {dias.map((d) => (
              <div
                key={d}
                onDragOver={(e) => esAdmin && e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  soltar(d, e.dataTransfer.getData("text/plain"));
                }}
                className={`min-h-64 rounded-2xl p-1.5 ${d === hoy ? "bg-marca-claro" : "bg-gray-100"}`}
              >
                <Link href={url({ dia: d, vista: "dia" })} className="mb-1.5 block px-1 text-xs font-semibold capitalize text-gray-600">
                  {nombreDia(d)}
                </Link>
                <div className="space-y-1.5">
                  {delDia(d).map((c) => (
                    <TarjetaCita key={c.id} c={c} esAdmin={esAdmin} onEditar={setEditando} compacta />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : esAdmin && !tecnicoFiltro && tecnicos.length > 0 ? (
        /* Día (admin): una columna por técnico */
        <div className="grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
          {[...tecnicos.map((t) => ({ id: t.id, nombre: t.nombre, color: t.color })), { id: "", nombre: "Sin técnico", color: GRIS }].map((t) => {
            const lista = delDia(dia).filter((c) => (c.tecnico_id ?? "") === t.id);
            if (!t.id && !lista.length) return null;
            return (
              <div key={t.id || "sin"} className="rounded-2xl bg-gray-100 p-2">
                <p className="mb-2 flex items-center gap-1.5 px-1 text-sm font-semibold text-gray-700">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} /> {t.nombre}
                  <span className="ml-auto text-xs font-normal text-gray-500">{lista.length}</span>
                </p>
                <ListaDia citas={lista} esAdmin={esAdmin} onEditar={setEditando} />
              </div>
            );
          })}
        </div>
      ) : (
        <ListaDia citas={delDia(dia)} esAdmin={esAdmin} onEditar={setEditando} />
      )}

      {esAdmin && porAgendar.length > 0 && (
        <details className="tarjeta group mt-6 overflow-hidden" open={porAgendar.length <= 4}>
          <summary className="sin-flecha flex min-h-14 cursor-pointer items-center gap-3 px-4 font-bold text-gray-900 hover:bg-gray-50">
            Por agendar
            <span className="rounded-full bg-acento-claro px-2 py-0.5 text-xs font-bold text-acento-oscuro tabular-nums">{porAgendar.length}</span>
            <span className="ml-auto text-sm font-semibold text-marca group-open:hidden">Ver</span>
            <span className="ml-auto hidden text-sm font-semibold text-gray-500 group-open:inline">Ocultar</span>
          </summary>
          <div className="border-t border-gray-100 bg-gray-50 p-3">
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {porAgendar.map((c) => (
                <li key={c.id}>
                  <TarjetaCita c={c} esAdmin onEditar={setEditando} compacta />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-gray-500">En el computador también puedes arrastrarlas a un día.</p>
          </div>
        </details>
      )}

      {editando && (
        <EditarCita
          cita={editando}
          tecnicos={tecnicos}
          diaSugerido={dia}
          onCerrar={() => setEditando(null)}
          onGuardado={() => {
            setEditando(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function ListaDia({ citas, esAdmin, onEditar }: { citas: Cita[]; esAdmin: boolean; onEditar: (c: Cita) => void }) {
  if (!citas.length) return <p className="tarjeta p-4 text-center text-sm text-gray-500">Sin citas.</p>;
  return (
    <ul className="space-y-2">
      {citas.map((c) => (
        <li key={c.id}>
          <TarjetaCita c={c} esAdmin={esAdmin} onEditar={onEditar} />
        </li>
      ))}
    </ul>
  );
}

function EditarCita({
  cita,
  tecnicos,
  diaSugerido,
  onCerrar,
  onGuardado,
}: {
  cita: Cita;
  tecnicos: TecnicoResumen[];
  diaSugerido: string;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const [fecha, setFecha] = useState(aInputFechaHora(cita.fecha_revision) || `${diaSugerido}T09:00`);
  const [tecnico, setTecnico] = useState(cita.tecnico_id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [guardando, startTransition] = useTransition();

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center" onClick={onCerrar}>
      <div className="safe-bottom w-full max-w-md rounded-t-2xl bg-white p-5 md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-bold text-gray-900">{cita.fecha_revision ? "Mover cita" : "Agendar revisión"}</h2>
        <p className="mb-4 text-sm text-gray-600">
          #{cita.numero} · {cita.clientes?.nombre} · {cita.equipo_o_problema}
        </p>
        <div className="space-y-3">
          <label className="block text-sm font-medium text-gray-700">
            Fecha y hora
            <input type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} className={`${claseInput} mt-1`} />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Técnico
            <select value={tecnico} onChange={(e) => setTecnico(e.target.value)} className={`${claseInput} mt-1`}>
              <option value="">Sin asignar</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </label>
          <MensajeError error={error} />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={guardando}
              onClick={() =>
                startTransition(async () => {
                  const r = await reprogramarCita(cita.id, deInputFechaHora(fecha), tecnico || null);
                  if (r.error) setError(r.error);
                  else onGuardado();
                })
              }
              className={`${claseBoton} flex-1`}
            >
              {guardando ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" onClick={onCerrar} className={claseBotonSecundario}>
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
