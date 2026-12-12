import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { EQUIPOS, formatoCOP, formatoFechaHora, formatoTelefono, METODOS_PAGO } from "@/lib/formato";
import type { MetodoPago, TipoEquipo } from "@/lib/tipos";

export type DatosComprobante = {
  negocio: { nombre: string; telefono_whatsapp: string; ciudad: string; direccion: string | null; nota_comprobante: string | null };
  logo: Buffer | null;
  orden: {
    numero: number;
    tipo_equipo: TipoEquipo;
    equipo_o_problema: string;
    diagnostico: string | null;
    descripcion_trabajo: string | null;
    valor_revision: number;
    valor_revision_cobrado: number;
    reparacion_aceptada: boolean;
    valor_mano_obra: number;
    total_cobrado: number;
    etapa: string;
    fecha_cobro: string | null;
    metodo_pago: MetodoPago | null;
    created_at: string;
  };
  cliente: { nombre: string; telefono_whatsapp: string; direccion: string | null; barrio: string | null };
  tecnico: string | null;
  repuestos: { descripcion: string; cantidad: number; precio_cliente: number }[];
  generado: Date;
};

const AZUL = "#1f6fd1";
const s = StyleSheet.create({
  page: { padding: 36, fontSize: 10, fontFamily: "Helvetica", color: "#1f2937" },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 18 },
  logo: { width: 70, height: 65, marginRight: 14 },
  negocio: { fontSize: 18, fontFamily: "Helvetica-Bold", color: AZUL },
  sub: { color: "#6b7280", marginTop: 2 },
  titulo: { flexDirection: "row", justifyContent: "space-between", backgroundColor: "#e8f0fa", padding: 10, borderRadius: 4, marginBottom: 14 },
  tituloTxt: { fontSize: 13, fontFamily: "Helvetica-Bold", color: AZUL },
  bloque: { marginBottom: 12 },
  etiqueta: { fontSize: 8, color: "#6b7280", textTransform: "uppercase", marginBottom: 3, fontFamily: "Helvetica-Bold" },
  fila: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: "#e5e7eb" },
  thead: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: "#9ca3af" },
  col1: { flex: 1 },
  colN: { width: 40, textAlign: "center" },
  colV: { width: 90, textAlign: "right" },
  total: { flexDirection: "row", justifyContent: "space-between", marginTop: 8, padding: 10, backgroundColor: AZUL, borderRadius: 4 },
  totalTxt: { color: "white", fontSize: 13, fontFamily: "Helvetica-Bold" },
  nota: { marginTop: 14, color: "#4b5563" },
  pie: { position: "absolute", bottom: 28, left: 36, right: 36, textAlign: "center", fontSize: 8, color: "#9ca3af" },
  dos: { flexDirection: "row", gap: 16 },
  mitad: { flex: 1 },
});

export function ComprobantePDF({ d }: { d: DatosComprobante }) {
  const o = d.orden;
  const metodo = METODOS_PAGO.find((m) => m.valor === o.metodo_pago)?.nombre;
  const cobrada = o.etapa === "cobrado";

  return (
    <Document title={`Comprobante ${o.numero} - ${d.negocio.nombre}`} author={d.negocio.nombre} language="es">
      <Page size="LETTER" style={s.page}>
        <View style={s.header}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          {d.logo && <Image src={d.logo} style={s.logo} />}
          <View>
            <Text style={s.negocio}>{d.negocio.nombre}</Text>
            <Text style={s.sub}>Servicio técnico de lavadoras y neveras</Text>
            <Text style={s.sub}>
              WhatsApp {formatoTelefono(d.negocio.telefono_whatsapp)} · {d.negocio.ciudad}
              {d.negocio.direccion ? ` · ${d.negocio.direccion}` : ""}
            </Text>
          </View>
        </View>

        <View style={s.titulo}>
          <Text style={s.tituloTxt}>Comprobante de servicio N.º {o.numero}</Text>
          <Text>{formatoFechaHora((cobrada && o.fecha_cobro) || d.generado.toISOString())}</Text>
        </View>

        <View style={[s.bloque, s.dos]}>
          <View style={s.mitad}>
            <Text style={s.etiqueta}>Cliente</Text>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>{d.cliente.nombre}</Text>
            <Text>Tel. {formatoTelefono(d.cliente.telefono_whatsapp)}</Text>
            {(d.cliente.direccion || d.cliente.barrio) && (
              <Text>{[d.cliente.direccion, d.cliente.barrio].filter(Boolean).join(", ")}</Text>
            )}
          </View>
          <View style={s.mitad}>
            <Text style={s.etiqueta}>Equipo</Text>
            <Text style={{ fontFamily: "Helvetica-Bold" }}>{EQUIPOS[o.tipo_equipo]}</Text>
            <Text>{o.equipo_o_problema}</Text>
            {d.tecnico && <Text>Técnico: {d.tecnico}</Text>}
          </View>
        </View>

        {o.diagnostico && (
          <View style={s.bloque}>
            <Text style={s.etiqueta}>Diagnóstico</Text>
            <Text>{o.diagnostico}</Text>
          </View>
        )}
        {o.descripcion_trabajo && (
          <View style={s.bloque}>
            <Text style={s.etiqueta}>Trabajo realizado</Text>
            <Text>{o.descripcion_trabajo}</Text>
          </View>
        )}

        <View style={s.bloque}>
          <Text style={s.etiqueta}>Detalle</Text>
          <View style={s.thead}>
            <Text style={[s.col1, { fontFamily: "Helvetica-Bold" }]}>Concepto</Text>
            <Text style={[s.colN, { fontFamily: "Helvetica-Bold" }]}>Cant.</Text>
            <Text style={[s.colV, { fontFamily: "Helvetica-Bold" }]}>Valor</Text>
          </View>
          <View style={s.fila}>
            <Text style={s.col1}>
              Revisión / diagnóstico{o.reparacion_aceptada ? " (no se cobra al aceptar la reparación)" : ""}
            </Text>
            <Text style={s.colN}>1</Text>
            <Text style={s.colV}>{formatoCOP(o.valor_revision_cobrado)}</Text>
          </View>
          {o.valor_mano_obra > 0 && (
            <View style={s.fila}>
              <Text style={s.col1}>Valor del servicio</Text>
              <Text style={s.colN}>1</Text>
              <Text style={s.colV}>{formatoCOP(o.valor_mano_obra)}</Text>
            </View>
          )}
          {d.repuestos.map((r, i) => (
            <View key={i} style={s.fila}>
              <Text style={s.col1}>
                {r.descripcion}
                {r.cantidad > 1 ? ` (${formatoCOP(r.precio_cliente)} c/u)` : ""}
              </Text>
              <Text style={s.colN}>{r.cantidad}</Text>
              <Text style={s.colV}>{formatoCOP(r.precio_cliente * r.cantidad)}</Text>
            </View>
          ))}
          <View style={s.total}>
            <Text style={s.totalTxt}>{cobrada ? "Total pagado" : "Total"}</Text>
            <Text style={s.totalTxt}>{formatoCOP(o.total_cobrado)}</Text>
          </View>
          {cobrada && metodo && <Text style={{ marginTop: 6, textAlign: "right" }}>Forma de pago: {metodo}</Text>}
          {!cobrada && <Text style={{ marginTop: 6, textAlign: "right", color: "#b45309" }}>Pendiente de pago</Text>}
        </View>

        {d.negocio.nota_comprobante && <Text style={s.nota}>{d.negocio.nota_comprobante}</Text>}
        <Text style={s.nota}>¡Gracias por confiar en {d.negocio.nombre}!</Text>

        <Text style={s.pie} fixed>
          Comprobante de servicio. No es factura electrónica. Generado el {formatoFechaHora(d.generado.toISOString())}.
        </Text>
      </Page>
    </Document>
  );
}
