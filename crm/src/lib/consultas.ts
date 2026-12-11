import type { Etapa, TipoEquipo } from "./tipos";

/** Fila de orden para listas y tablero. */
export type OrdenLista = {
  id: string;
  numero: number;
  etapa: Etapa;
  tipo_equipo: TipoEquipo;
  equipo_o_problema: string;
  fecha_revision: string | null;
  total_cobrado: number;
  updated_at: string;
  tecnico_id: string | null;
  clientes: { id: string; nombre: string; barrio: string | null; telefono_whatsapp: string } | null;
  tecnicos: { nombre: string; color: string } | null;
};

export const CAMPOS_ORDEN_LISTA =
  "id, numero, etapa, tipo_equipo, equipo_o_problema, fecha_revision, total_cobrado, updated_at, tecnico_id, clientes(id, nombre, barrio, telefono_whatsapp), tecnicos(nombre, color)";
