"use client";

import { useActionState } from "react";
import { claseBoton, claseInput, Etiqueta, MensajeError, MensajeOk } from "@/components/ui";
import { nombreDeAcceso } from "@/lib/usuarios";
import { cambiarContrasenaDe, crearPersona, guardarTecnico, guardarUsuario, type EstadoAdmin } from "./actions";

export type TecnicoAdmin = {
  id: string;
  nombre: string;
  telefono: string | null;
  cedula: string | null;
  color: string;
  tipo_comision: "porcentaje_mano_obra" | "valor_fijo";
  valor_comision: number;
  profile_id: string | null;
  activo: boolean;
};

export type UsuarioAdmin = {
  id: string;
  nombre: string;
  email: string | null;
  rol: "admin" | "tecnico";
  activo: boolean;
};

export function FormTecnico({ tecnico, usuarios }: { tecnico?: TecnicoAdmin; usuarios: UsuarioAdmin[] }) {
  const [estado, accion, enviando] = useActionState<EstadoAdmin, FormData>(guardarTecnico.bind(null, tecnico?.id ?? null), {});
  const s = tecnico?.id ?? "nuevo";
  return (
    <form action={accion} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Etiqueta htmlFor={`tn-${s}`}>Nombre</Etiqueta>
          <input id={`tn-${s}`} name="nombre" defaultValue={tecnico?.nombre} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor={`tt-${s}`} opcional>
            Teléfono
          </Etiqueta>
          <input id={`tt-${s}`} name="telefono" type="tel" defaultValue={tecnico?.telefono ?? ""} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor={`tcc-${s}`} opcional>
            Cédula (sale en la orden de servicio)
          </Etiqueta>
          <input id={`tcc-${s}`} name="cedula" inputMode="numeric" defaultValue={tecnico?.cedula ?? ""} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor={`tc-${s}`}>Tipo de comisión</Etiqueta>
          <select id={`tc-${s}`} name="tipo_comision" defaultValue={tecnico?.tipo_comision ?? "porcentaje_mano_obra"} className={claseInput}>
            <option value="porcentaje_mano_obra">% del valor del servicio</option>
            <option value="valor_fijo">Valor fijo por orden cobrada</option>
          </select>
        </div>
        <div>
          <Etiqueta htmlFor={`tv-${s}`}>Valor (% o pesos)</Etiqueta>
          <input id={`tv-${s}`} name="valor_comision" inputMode="numeric" defaultValue={tecnico?.valor_comision ?? ""} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor={`tu-${s}`}>Usuario con el que entra</Etiqueta>
          <select id={`tu-${s}`} name="profile_id" defaultValue={tecnico?.profile_id ?? ""} className={claseInput}>
            <option value="">Sin usuario</option>
            {usuarios.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nombre} ({nombreDeAcceso(u.email)})
              </option>
            ))}
          </select>
        </div>
        <div>
          <Etiqueta htmlFor={`tk-${s}`}>Color en la agenda</Etiqueta>
          <input
            id={`tk-${s}`}
            name="color"
            type="color"
            defaultValue={tecnico?.color ?? "#16a34a"}
            className="h-12 w-full rounded-xl border border-gray-300 bg-white p-1"
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" name="activo" defaultChecked={tecnico?.activo ?? true} className="h-4 w-4" />
        Activo (si lo desactivas deja de ver órdenes y no aparece para asignar)
      </label>
      <p className="text-xs text-gray-500">La comisión nueva aplica solo a las órdenes que se cobren desde ahora; las ya cobradas no cambian.</p>
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
      <button disabled={enviando} className={`${claseBoton} w-full`}>
        {enviando ? "Guardando…" : tecnico ? "Guardar técnico" : "Crear técnico"}
      </button>
    </form>
  );
}

export function FormUsuario({ usuario, esYo }: { usuario: UsuarioAdmin; esYo: boolean }) {
  const [estado, accion, enviando] = useActionState<EstadoAdmin, FormData>(guardarUsuario.bind(null, usuario.id), {});
  return (
    <form action={accion} className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <input name="nombre" defaultValue={usuario.nombre} aria-label="Nombre" className={`${claseInput} py-2 text-sm`} />
        <select name="rol" defaultValue={usuario.rol} disabled={esYo} aria-label="Rol" className={`${claseInput} py-2 text-sm`}>
          <option value="admin">Administrador</option>
          <option value="tecnico">Técnico</option>
        </select>
      </div>
      {esYo && <input type="hidden" name="rol" value={usuario.rol} />}
      {esYo && <input type="hidden" name="activo" value="on" />}
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" name="activo" defaultChecked={usuario.activo} disabled={esYo} className="h-4 w-4" />
          Activo
        </label>
        <button disabled={enviando} className="rounded-lg bg-marca px-3 py-1.5 text-sm font-semibold text-white">
          Guardar
        </button>
      </div>
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
    </form>
  );
}

export function FormNuevaPersona() {
  const [estado, accion, enviando] = useActionState<EstadoAdmin, FormData>(crearPersona, {});
  return (
    <form action={accion} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Etiqueta htmlFor="np-nombre">Nombre</Etiqueta>
          <input id="np-nombre" name="nombre" placeholder="Raimon Anton" className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="np-rol">Rol</Etiqueta>
          <select id="np-rol" name="rol" defaultValue="tecnico" className={claseInput}>
            <option value="tecnico">Técnico</option>
            <option value="admin">Administrador</option>
          </select>
        </div>
        <div>
          <Etiqueta htmlFor="np-usuario">Usuario para entrar</Etiqueta>
          <input id="np-usuario" name="usuario" placeholder="raimon" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="np-clave">Contraseña (mínimo 8)</Etiqueta>
          <input id="np-clave" name="contrasena" type="text" autoComplete="new-password" className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="np-tc">Tipo de comisión</Etiqueta>
          <select id="np-tc" name="tipo_comision" defaultValue="porcentaje_mano_obra" className={claseInput}>
            <option value="porcentaje_mano_obra">% del valor del servicio</option>
            <option value="valor_fijo">Valor fijo por orden cobrada</option>
          </select>
        </div>
        <div>
          <Etiqueta htmlFor="np-tv">Valor (% o pesos)</Etiqueta>
          <input id="np-tv" name="valor_comision" inputMode="numeric" className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="np-tel" opcional>
            Teléfono
          </Etiqueta>
          <input id="np-tel" name="telefono" type="tel" className={claseInput} />
        </div>
        <div>
          <Etiqueta htmlFor="np-color">Color en la agenda</Etiqueta>
          <input id="np-color" name="color" type="color" defaultValue="#16a34a" className="h-12 w-full rounded-xl border border-gray-300 bg-white p-1" />
        </div>
      </div>
      <p className="text-xs text-gray-500">
        La comisión, el teléfono y el color solo aplican a técnicos. No necesita correo: entra con el usuario y la contraseña. Luego puede cambiar su contraseña
        en Más.
      </p>
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
      <button disabled={enviando} className={`${claseBoton} w-full`}>
        {enviando ? "Creando…" : "Crear persona"}
      </button>
    </form>
  );
}

export function FormContrasenaDe({ id }: { id: string }) {
  const [estado, accion, enviando] = useActionState<EstadoAdmin, FormData>(cambiarContrasenaDe.bind(null, id), {});
  return (
    <form action={accion} className="mt-2 space-y-2">
      <div className="flex gap-2">
        <input
          name="contrasena"
          type="text"
          autoComplete="new-password"
          placeholder="Contraseña nueva"
          aria-label="Contraseña nueva"
          className={`${claseInput} py-2 text-sm`}
        />
        <button disabled={enviando} className="shrink-0 rounded-lg border border-marca px-3 py-1.5 text-sm font-semibold text-marca">
          Cambiar
        </button>
      </div>
      <MensajeError error={estado.error} />
      <MensajeOk texto={estado.ok} />
    </form>
  );
}
