// Tipos de la base de datos (escritos a mano para la Fase 1).
// Cuando haya proyecto de Supabase se pueden generar con:
//   npx supabase gen types typescript --project-id <id> > src/lib/database.types.ts

export type Rol = "admin" | "tecnico";

export type Etapa =
  | "lead_nuevo"
  | "revision_agendada"
  | "revisado"
  | "cotizado"
  | "reparacion_aprobada"
  | "terminado"
  | "cobrado"
  | "perdido";

export type TipoEquipo = "lavadora" | "nevera" | "otro";

export type MetodoPago = "efectivo" | "nequi" | "daviplata" | "transferencia" | "otro";

export interface Orden {
  id: string;
  numero: number;
  cliente_id: string;
  tecnico_id: string | null;
  campana_id: string | null;
  tipo_equipo: TipoEquipo;
  equipo_o_problema: string;
  etapa: Etapa;
  fecha_revision: string | null;
  diagnostico: string | null;
  valor_revision: number;
  reparacion_aceptada: boolean;
  valor_mano_obra: number;
  descripcion_trabajo: string | null;
  motivo_perdida: string | null;
  fecha_cobro: string | null;
  metodo_pago: MetodoPago | null;
  valor_revision_cobrado: number;
  total_repuestos_cliente: number;
  costo_repuestos: number;
  total_cobrado: number;
  comision_tecnico: number | null;
  created_at: string;
}

export interface Cliente {
  id: string;
  nombre: string;
  telefono_whatsapp: string;
  direccion: string | null;
  barrio: string | null;
  campana_id: string | null;
  notas: string | null;
}
