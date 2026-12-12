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
  comprobante_pago_path: string | null;
  abono: number;
  created_at: string;
  updated_at: string;
}

export type Plataforma = "meta" | "referido" | "organico" | "otro";

export interface Campana {
  id: string;
  nombre: string;
  plataforma: Plataforma;
  mensaje_whatsapp: string | null;
  activa: boolean;
}

export interface TecnicoResumen {
  id: string;
  nombre: string;
  color: string;
  activo: boolean;
}

export interface Cliente {
  id: string;
  nombre: string;
  telefono_whatsapp: string;
  direccion: string | null;
  barrio: string | null;
  cedula: string | null;
  campana_id: string | null;
  notas: string | null;
}

export interface WaConversacion {
  id: string;
  telefono: string | null;
  usuario: string | null;
  nombre: string | null;
  cliente_id: string | null;
  campana_id: string | null;
  anuncio_id: string | null;
  anuncio_titulo: string | null;
  ultimo_texto: string | null;
  ultimo_at: string | null;
  ultimo_entrante_at: string | null;
  no_leidos: number;
  asignado_a: string | null;
  etiquetas: string[];
}

export type EstadoWa = "recibido" | "pendiente" | "enviado" | "entregado" | "leido" | "fallido";

export interface WaMensaje {
  id: string;
  wamid: string;
  direccion: "entrante" | "saliente";
  tipo: string;
  texto: string | null;
  media_url: string | null;
  estado: EstadoWa;
  error: string | null;
  origen: string | null;
  enviado_at: string;
  responde_a?: string | null;
}
