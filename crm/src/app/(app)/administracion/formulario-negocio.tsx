"use client";

import { useActionState } from "react";
import { claseBoton, claseInput, Etiqueta, MensajeError, MensajeOk } from "@/components/ui";
import { guardarNegocio, type EstadoAdmin } from "./actions";

export type DatosNegocio = {
  nit: string | null;
  direccion: string | null;
  cuenta_banco: string | null;
  cuenta_tipo: string | null;
  cuenta_numero: string | null;
  cuenta_titular: string | null;
  cuenta_documento: string | null;
  condiciones_orden: string | null;
};

export function FormNegocio({ datos }: { datos: DatosNegocio | null }) {
  const [estado, accion, enviando] = useActionState<EstadoAdmin, FormData>(guardarNegocio, {});
  const d = datos;
  return (
    <form action={accion} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Etiqueta htmlFor="ng-nit" opcional>NIT o cédula del negocio</Etiqueta>
          <input id="ng-nit" name="nit" defaultValue={d?.nit ?? ""} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="ng-dir" opcional>Dirección</Etiqueta>
          <input id="ng-dir" name="direccion" defaultValue={d?.direccion ?? ""} className={claseInput} />
        </div>
      </div>

      <p className="pt-1 text-sm font-bold text-gray-900">Cuenta para transferir</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Etiqueta htmlFor="ng-banco">Banco o billetera</Etiqueta>
          <input id="ng-banco" name="cuenta_banco" placeholder="Bancolombia, Nequi…" defaultValue={d?.cuenta_banco ?? ""} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="ng-tipo" opcional>Tipo de cuenta</Etiqueta>
          <select id="ng-tipo" name="cuenta_tipo" defaultValue={d?.cuenta_tipo ?? ""} className={claseInput}>
            <option value="">—</option>
            <option value="Ahorros">Ahorros</option>
            <option value="Corriente">Corriente</option>
            <option value="Billetera digital">Billetera digital</option>
          </select>
        </div>
        <div>
          <Etiqueta htmlFor="ng-num">Número de cuenta o celular</Etiqueta>
          <input id="ng-num" name="cuenta_numero" inputMode="numeric" defaultValue={d?.cuenta_numero ?? ""} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="ng-tit">Titular</Etiqueta>
          <input id="ng-tit" name="cuenta_titular" defaultValue={d?.cuenta_titular ?? ""} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="ng-doc" opcional>Cédula o NIT del titular</Etiqueta>
          <input id="ng-doc" name="cuenta_documento" defaultValue={d?.cuenta_documento ?? ""} className={claseInput} />
        </div>
      </div>

      <div>
        <Etiqueta htmlFor="ng-cond" opcional>Garantía y condiciones (salen en la orden de servicio)</Etiqueta>
        <textarea id="ng-cond" name="condiciones_orden" rows={4} defaultValue={d?.condiciones_orden ?? ""} className={claseInput} />
      </div>
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
      <button disabled={enviando} className={`${claseBoton} w-full`}>
        {enviando ? "Guardando…" : "Guardar datos del negocio"}
      </button>
    </form>
  );
}
