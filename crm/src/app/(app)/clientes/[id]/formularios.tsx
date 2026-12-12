"use client";

import { useActionState } from "react";
import type { Campana, Cliente } from "@/lib/tipos";
import { claseBoton, claseInput, Etiqueta, MensajeError, MensajeOk } from "@/components/ui";
import { guardarCliente, nuevaOrdenCliente, type EstadoCliente } from "../actions";

const inicial: EstadoCliente = {};

export function FormCliente({ cliente, campanas }: { cliente: Cliente; campanas: Campana[] }) {
  const [estado, accion, enviando] = useActionState(guardarCliente.bind(null, cliente.id), inicial);
  return (
    <form action={accion} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Etiqueta htmlFor="nombre">Nombre</Etiqueta>
          <input id="nombre" name="nombre" defaultValue={cliente.nombre} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="telefono_whatsapp">Teléfono / WhatsApp</Etiqueta>
          <input id="telefono_whatsapp" name="telefono_whatsapp" type="tel" defaultValue={cliente.telefono_whatsapp} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="cedula" opcional>Cédula</Etiqueta>
          <input id="cedula" name="cedula" inputMode="numeric" defaultValue={cliente.cedula ?? ""} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="barrio" opcional>Barrio</Etiqueta>
          <input id="barrio" name="barrio" defaultValue={cliente.barrio ?? ""} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="direccion" opcional>Dirección</Etiqueta>
          <input id="direccion" name="direccion" defaultValue={cliente.direccion ?? ""} className={claseInput} />
        </div>
      </div>
      <div>
        <Etiqueta htmlFor="campana_id">Campaña de origen</Etiqueta>
        <select id="campana_id" name="campana_id" defaultValue={cliente.campana_id ?? ""} className={claseInput}>
          <option value="">Sin campaña</option>
          {campanas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Etiqueta htmlFor="notas" opcional>Notas</Etiqueta>
        <textarea id="notas" name="notas" rows={2} defaultValue={cliente.notas ?? ""} className={claseInput} />
      </div>
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
      <button disabled={enviando} className={`${claseBoton} w-full`}>
        {enviando ? "Guardando…" : "Guardar contacto"}
      </button>
    </form>
  );
}

export function FormNuevaOrden({ clienteId, campanaId, campanas }: { clienteId: string; campanaId: string | null; campanas: Campana[] }) {
  const [estado, accion, enviando] = useActionState(nuevaOrdenCliente.bind(null, clienteId), inicial);
  return (
    <form action={accion} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Etiqueta htmlFor="tipo_equipo_n">Equipo</Etiqueta>
          <select id="tipo_equipo_n" name="tipo_equipo" className={claseInput}>
            <option value="lavadora">Lavadora</option>
            <option value="nevera">Nevera</option>
            <option value="otro">Otro</option>
          </select>
        </div>
        <div>
          <Etiqueta htmlFor="campana_n">Campaña</Etiqueta>
          <select id="campana_n" name="campana_id" defaultValue={campanaId ?? ""} className={claseInput}>
            <option value="">Sin campaña</option>
            {campanas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <Etiqueta htmlFor="problema_n">Problema</Etiqueta>
        <input id="problema_n" name="problema" placeholder="Ej: la nevera no enfría" className={claseInput} />
      </div>
      <MensajeError error={estado.error} />
      <button disabled={enviando} className={`${claseBoton} w-full`}>
        {enviando ? "Creando…" : "Crear orden"}
      </button>
    </form>
  );
}
