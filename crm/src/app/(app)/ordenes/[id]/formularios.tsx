"use client";

import { useActionState, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { comprimirImagen, extension } from "@/lib/imagen";
import {
  aInputFechaHora,
  ETAPAS,
  ETAPAS_TECNICO,
  formatoCOP,
  METODOS_PAGO,
  requiereComprobante,
  siguienteEtapa,
  etapaInfo,
} from "@/lib/formato";
import type { Campana, Etapa, MetodoPago, Orden, TecnicoResumen } from "@/lib/tipos";
import { claseBoton, claseBotonSecundario, claseInput, Etiqueta, MensajeError, MensajeOk } from "@/components/ui";
import { Icono } from "@/components/icono";
import {
  cambiarEtapaForm,
  cobrarOrden,
  guardarAsignacion,
  guardarCedulaCliente,
  registrarAbono,
  guardarTrabajo,
  marcarPerdida,
  type EstadoAccion,
} from "../actions";

const inicial: EstadoAccion = {};

/** Campo de pesos: muestra separador de miles mientras se escribe. */
function CampoPesos({ id, name, defaultValue, disabled }: { id: string; name: string; defaultValue: number; disabled?: boolean }) {
  const [valor, setValor] = useState(defaultValue ? defaultValue.toLocaleString("es-CO") : "");
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500">$</span>
      <input
        id={id}
        name={name}
        inputMode="numeric"
        disabled={disabled}
        value={valor}
        onChange={(e) => {
          const n = e.target.value.replace(/\D/g, "");
          setValor(n ? Number(n).toLocaleString("es-CO") : "");
        }}
        className={`${claseInput} pl-7`}
      />
    </div>
  );
}

export function CambioEtapa({ orden, esAdmin }: { orden: Orden; esAdmin: boolean }) {
  const [estado, accion, enviando] = useActionState(cambiarEtapaForm.bind(null, orden.id), inicial);
  const cerrada = orden.etapa === "cobrado" || orden.etapa === "perdido";
  const siguiente = siguienteEtapa(orden.etapa);
  const permitidas = (esAdmin ? ETAPAS.map((e) => e.valor) : ETAPAS_TECNICO).filter(
    (e) => e !== orden.etapa && e !== "cobrado" && e !== "perdido",
  );
  const puedeSiguiente = siguiente && siguiente !== "cobrado" && permitidas.includes(siguiente);

  if (cerrada) return null;

  return (
    <div className="space-y-2">
      {puedeSiguiente && (
        <form action={accion}>
          <input type="hidden" name="etapa" value={siguiente!} />
          <button disabled={enviando} className={`${claseBoton} w-full`}>
            Pasar a: {etapaInfo(siguiente!).nombre} →
          </button>
        </form>
      )}
      {orden.etapa === "terminado" && (
        <a href="#cobro" className={`${claseBoton} w-full bg-emerald-600 active:bg-emerald-700`}>
          Registrar cobro →
        </a>
      )}
      {permitidas.length > 0 && (
        <details className="group">
          <summary className="sin-flecha flex min-h-10 cursor-pointer list-none items-center justify-center gap-1 text-sm font-semibold text-gray-500">
            {puedeSiguiente || orden.etapa === "terminado" ? "Mover a otra etapa" : "Cambiar etapa"}
            <span className="transition-transform group-open:rotate-180">▾</span>
          </summary>
        <form action={accion} className="mt-2 flex gap-2">
          <select name="etapa" defaultValue="" required className={`${claseInput} py-2 text-sm`} aria-label="Mover a otra etapa">
            <option value="" disabled>
              Mover a otra etapa…
            </option>
            {permitidas.map((e) => (
              <option key={e} value={e}>
                {etapaInfo(e).nombre}
              </option>
            ))}
          </select>
          <button disabled={enviando} className={`${claseBotonSecundario} py-2 text-sm`}>
            Mover
          </button>
        </form>
        </details>
      )}
      <MensajeError error={estado.error} />
    </div>
  );
}

export function FormAsignacion({
  orden,
  tecnicos,
  campanas,
}: {
  orden: Orden;
  tecnicos: TecnicoResumen[];
  campanas: Campana[];
}) {
  const [estado, accion, enviando] = useActionState(guardarAsignacion.bind(null, orden.id), inicial);
  return (
    <form action={accion} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Etiqueta htmlFor="tecnico_id">Técnico</Etiqueta>
          <select id="tecnico_id" name="tecnico_id" defaultValue={orden.tecnico_id ?? ""} className={claseInput}>
            <option value="">Sin asignar</option>
            {tecnicos
              .filter((t) => t.activo || t.id === orden.tecnico_id)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
          </select>
        </div>
        <div>
          <Etiqueta htmlFor="fecha_revision">Fecha y hora de la revisión</Etiqueta>
          <input
            id="fecha_revision"
            name="fecha_revision"
            type="datetime-local"
            defaultValue={aInputFechaHora(orden.fecha_revision)}
            className={claseInput}
          />
        </div>
        <div>
          <Etiqueta htmlFor="tipo_equipo">Equipo</Etiqueta>
          <select id="tipo_equipo" name="tipo_equipo" defaultValue={orden.tipo_equipo} className={claseInput}>
            <option value="lavadora">Lavadora</option>
            <option value="nevera">Nevera</option>
            <option value="otro">Otro</option>
          </select>
        </div>
      </div>
      <div>
        <Etiqueta htmlFor="equipo_o_problema">Equipo o problema</Etiqueta>
        <textarea id="equipo_o_problema" name="equipo_o_problema" rows={2} defaultValue={orden.equipo_o_problema} className={claseInput} />
      </div>
      <div>
        <Etiqueta htmlFor="campana_id">Campaña de origen</Etiqueta>
        <select id="campana_id" name="campana_id" defaultValue={orden.campana_id ?? ""} className={claseInput}>
          <option value="">Sin campaña</option>
          {campanas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
              {c.activa ? "" : " (inactiva)"}
            </option>
          ))}
        </select>
      </div>
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
      <button disabled={enviando} className={`${claseBoton} w-full`}>
        {enviando ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}

export function FormTrabajo({ orden, editable }: { orden: Orden; editable: boolean }) {
  const [estado, accion, enviando] = useActionState(guardarTrabajo.bind(null, orden.id), inicial);
  return (
    <form action={accion} className="space-y-3">
      <div>
        <Etiqueta htmlFor="diagnostico">Diagnóstico</Etiqueta>
        <textarea id="diagnostico" name="diagnostico" rows={3} disabled={!editable} defaultValue={orden.diagnostico ?? ""} className={claseInput} />
      </div>
      <div>
        <Etiqueta htmlFor="valor_mano_obra">Valor del servicio</Etiqueta>
        <CampoPesos id="valor_mano_obra" name="valor_mano_obra" defaultValue={orden.valor_mano_obra} disabled={!editable} />
      </div>
      <div>
        <Etiqueta htmlFor="descripcion_trabajo">Trabajo realizado</Etiqueta>
        <textarea
          id="descripcion_trabajo"
          name="descripcion_trabajo"
          rows={3}
          disabled={!editable}
          defaultValue={orden.descripcion_trabajo ?? ""}
          className={claseInput}
        />
      </div>
      {editable && (
        <>
          <MensajeError error={estado.error} />
          <MensajeOk texto={estado.ok} />
          <button disabled={enviando} className={`${claseBoton} w-full`}>
            {enviando ? "Guardando…" : "Guardar"}
          </button>
        </>
      )}
    </form>
  );
}

export function FormCobro({ orden, saldo }: { orden: Orden; saldo: number }) {
  const [estado, accion, enviando] = useActionState(cobrarOrden.bind(null, orden.id), inicial);
  const [metodo, setMetodo] = useState<MetodoPago | "">("");
  const [ruta, setRuta] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [errorSubida, setErrorSubida] = useState<string | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);

  async function subir(original: File) {
    setErrorSubida(null);
    setSubiendo(true);
    setVista(URL.createObjectURL(original));
    try {
      const f = await comprimirImagen(original);
      const path = `${orden.id}/pago-${Date.now()}.${extension(f)}`;
      const supabase = createClient();
      const { error } = await supabase.storage.from("orden-fotos").upload(path, f, { contentType: f.type || "image/jpeg" });
      if (error) throw error;
      setRuta(path);
    } catch (e) {
      setRuta("");
      setErrorSubida(`No se pudo subir la captura: ${e instanceof Error ? e.message : "error"}`);
    } finally {
      setSubiendo(false);
    }
  }

  const necesita = requiereComprobante(metodo || null);
  if (saldo === 0 && orden.abono > 0) {
    return (
      <form action={accion} className="space-y-3">
        <p className="text-sm text-gray-600">El cliente ya pagó todo con abonos. Marca la orden como cobrada para cerrarla.</p>
        <input type="hidden" name="metodo_pago" value="otro" />
        <MensajeError error={estado.error} />
        <MensajeOk texto={estado.ok} />
        <button disabled={enviando} className={`${claseBoton} w-full bg-emerald-600 active:bg-emerald-700`}>
          {enviando ? "Guardando…" : "Marcar como cobrada"}
        </button>
      </form>
    );
  }
  return (
    <form action={accion} className="space-y-3">
      <p className="text-sm text-gray-600">
        {orden.abono > 0 ? "Saldo a cobrar" : "Total a cobrar"}: <b className="text-lg text-gray-900">{formatoCOP(saldo)}</b>
      </p>
      <input type="hidden" name="metodo_pago" value={metodo} />
      <input type="hidden" name="comprobante_pago_path" value={necesita ? ruta : ""} />
      <div>
        <span className="mb-1 block text-sm font-medium text-gray-700">Método de pago</span>
        <div className="grid grid-cols-3 gap-2">
          {METODOS_PAGO.map((m) => (
            <button
              key={m.valor}
              type="button"
              aria-pressed={metodo === m.valor}
              onClick={() => setMetodo(m.valor)}
              className={`rounded-xl border px-2 py-2.5 text-sm font-medium ${metodo === m.valor ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-gray-300 bg-white text-gray-700"}`}
            >
              {m.nombre}
            </button>
          ))}
        </div>
      </div>
      {necesita && (
        <div className="rounded-xl border border-dashed border-gray-300 p-3">
          <p className="mb-2 text-sm font-medium text-gray-700">Captura del comprobante (obligatoria)</p>
          <input
            ref={archivo}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void subir(f);
            }}
          />
          <button type="button" onClick={() => archivo.current?.click()} className={`${claseBotonSecundario} w-full`} disabled={subiendo}>
            {!subiendo && !ruta && <Icono nombre="camara" className="h-5 w-5" />}
            {subiendo ? "Subiendo…" : ruta ? "Cambiar captura" : "Subir captura"}
          </button>
          {vista && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={vista} alt="Vista previa de la captura" className="mt-2 max-h-48 rounded-lg" />
          )}
          {ruta && !subiendo && <p className="mt-1 text-xs text-emerald-700">Captura subida ✓</p>}
          <MensajeError error={errorSubida} />
        </div>
      )}
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
      <button
        disabled={enviando || subiendo || !metodo || (necesita && !ruta)}
        className={`${claseBoton} w-full bg-emerald-600 active:bg-emerald-700`}
      >
        {enviando ? "Guardando…" : `Cobrar ${formatoCOP(saldo)} y cerrar la orden`}
      </button>
    </form>
  );
}

const METODOS_ABONO = METODOS_PAGO.filter((m) => m.valor !== "otro");

export function FormAbono({ orden, saldo }: { orden: Orden; saldo: number }) {
  const [estado, accion, enviando] = useActionState(registrarAbono.bind(null, orden.id), inicial);
  const [metodo, setMetodo] = useState<MetodoPago | "">("");
  return (
    <form action={accion} className="space-y-3" key={orden.abono}>
      <div>
        <Etiqueta htmlFor="abono-valor">Valor del abono</Etiqueta>
        <CampoPesos id="abono-valor" name="valor" defaultValue={0} />
        <p className="mt-1 text-xs text-gray-500">Saldo pendiente: {formatoCOP(saldo)}</p>
      </div>
      <input type="hidden" name="metodo" value={metodo} />
      <div>
        <span className="mb-1 block text-sm font-medium text-gray-700">¿Cómo pagó?</span>
        <div className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-4">
          {METODOS_ABONO.map((m) => (
            <button
              key={m.valor}
              type="button"
              aria-pressed={metodo === m.valor}
              onClick={() => setMetodo(m.valor)}
              className={`rounded-xl border px-2 py-2.5 text-sm font-medium ${metodo === m.valor ? "border-marca bg-marca-claro text-marca-oscuro" : "border-gray-300 bg-white text-gray-700"}`}
            >
              {m.nombre}
            </button>
          ))}
        </div>
      </div>
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
      <button disabled={enviando || !metodo} className={`${claseBoton} w-full`}>
        {enviando ? "Guardando…" : "Guardar abono"}
      </button>
    </form>
  );
}

/** Abono o cobro final, en el mismo lugar. */
export function PanelCobro({ orden, saldo, soloCobro }: { orden: Orden; saldo: number; soloCobro?: boolean }) {
  if (soloCobro) return <FormCobro orden={orden} saldo={saldo} />;
  return <Pestanas orden={orden} saldo={saldo} />;
}

function Pestanas({ orden, saldo }: { orden: Orden; saldo: number }) {
  const [modo, setModo] = useState<"abono" | "cobro">(orden.etapa === "terminado" || saldo === 0 ? "cobro" : "abono");
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1" role="tablist">
        {(
          [
            ["abono", "Registrar abono"],
            ["cobro", saldo === 0 ? "Cerrar orden" : "Cobrar saldo"],
          ] as const
        ).map(([v, t]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={modo === v}
            onClick={() => setModo(v)}
            disabled={v === "abono" && saldo === 0}
            className={`min-h-10 rounded-lg text-sm font-semibold disabled:opacity-40 ${modo === v ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"}`}
          >
            {t}
          </button>
        ))}
      </div>
      {modo === "abono" ? <FormAbono orden={orden} saldo={saldo} /> : <FormCobro orden={orden} saldo={saldo} />}
    </div>
  );
}

export function FormCedula({ ordenId, cedula }: { ordenId: string; cedula: string | null }) {
  const [estado, accion, enviando] = useActionState(guardarCedulaCliente.bind(null, ordenId), inicial);
  return (
    <form action={accion} className="mt-3 space-y-1.5">
      <Etiqueta htmlFor="cedula-cliente">Cédula del cliente</Etiqueta>
      <div className="flex gap-2">
        <input id="cedula-cliente" name="cedula" inputMode="numeric" defaultValue={cedula ?? ""} placeholder="Sale en la orden de servicio" className={claseInput} />
        <button disabled={enviando} className={`${claseBotonSecundario} shrink-0 px-4`}>
          {enviando ? "…" : "Guardar"}
        </button>
      </div>
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
    </form>
  );
}

export function FormPerdida({ orden }: { orden: Orden }) {
  const [estado, accion, enviando] = useActionState(marcarPerdida.bind(null, orden.id), inicial);
  return (
    <form action={accion} className="space-y-3">
      <div>
        <Etiqueta htmlFor="motivo_perdida">Motivo</Etiqueta>
        <input
          id="motivo_perdida"
          name="motivo_perdida"
          placeholder="Ej: le pareció caro, no contestó, compró nuevo…"
          className={claseInput}
        />
      </div>
      <MensajeError error={estado.error} />
      <button disabled={enviando} className={`${claseBotonSecundario} w-full text-rose-700`}>
        Marcar como perdida
      </button>
    </form>
  );
}

export type { Etapa };
