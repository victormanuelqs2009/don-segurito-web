import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { EQUIPOS, formatoCOP, formatoFechaCorta, formatoFechaHora, formatoTelefono, METODOS_PAGO } from "@/lib/formato";
import type { MetodoPago, TipoEquipo } from "@/lib/tipos";

export type DatosOrdenServicio = {
  negocio: {
    nombre: string;
    nit: string | null;
    telefono_whatsapp: string;
    ciudad: string;
    direccion: string | null;
    cuenta_banco: string | null;
    cuenta_tipo: string | null;
    cuenta_numero: string | null;
    cuenta_titular: string | null;
    cuenta_documento: string | null;
    condiciones_orden: string | null;
  };
  logo: Buffer | null;
  orden: {
    numero: number;
    tipo_equipo: TipoEquipo;
    equipo_o_problema: string;
    diagnostico: string | null;
    descripcion_trabajo: string | null;
    valor_mano_obra: number;
    valor_revision_cobrado: number;
    fecha_revision: string | null;
    etapa: string;
    fecha_cobro: string | null;
    metodo_pago: MetodoPago | null;
  };
  /** Abonos hasta la fecha de este documento (el último es el del recibo, si lo hay). */
  abonos: { valor: number; metodo: MetodoPago; created_at: string }[];
  /** Si el PDF es el recibo de un abono puntual. */
  recibo: { valor: number; metodo: MetodoPago; created_at: string } | null;
  total: number;
  cliente: { nombre: string; cedula: string | null; telefono_whatsapp: string; direccion: string | null; barrio: string | null };
  tecnico: { nombre: string; cedula: string | null; telefono: string | null } | null;
  repuestos: { descripcion: string; cantidad: number; precio_cliente: number }[];
  generado: Date;
};

const AZUL = "#1f6fd1";
const TINTA = "#0c1f3d";
const GRIS = "#6b7280";
const LINEA = "#e5e7eb";
const NARANJA = "#ea6a0c";

const s = StyleSheet.create({
  page: { paddingTop: 30, paddingBottom: 50, paddingHorizontal: 36, fontSize: 9.5, fontFamily: "Helvetica", color: "#1f2937" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  marca: { flexDirection: "row", alignItems: "center" },
  logo: { width: 62, height: 58, marginRight: 12 },
  negocio: { fontSize: 18, fontFamily: "Helvetica-Bold", color: TINTA },
  sub: { color: GRIS, marginTop: 2, fontSize: 8.5 },
  caja: { borderWidth: 1, borderColor: AZUL, borderRadius: 4, paddingVertical: 6, paddingHorizontal: 10, alignItems: "center" },
  cajaTit: { fontSize: 8, fontFamily: "Helvetica-Bold", color: AZUL, textTransform: "uppercase" },
  cajaNum: { fontSize: 15, fontFamily: "Helvetica-Bold", color: TINTA, marginTop: 2 },
  banda: { backgroundColor: TINTA, borderRadius: 4, paddingVertical: 7, paddingHorizontal: 10, marginBottom: 12, flexDirection: "row", justifyContent: "space-between" },
  bandaTxt: { color: "white", fontFamily: "Helvetica-Bold", fontSize: 11 },
  bandaSub: { color: "#c7d2e3", fontSize: 9 },
  dos: { flexDirection: "row", gap: 12, marginBottom: 10 },
  panel: { flex: 1, borderWidth: 0.75, borderColor: LINEA, borderRadius: 4, padding: 9 },
  equipo: { borderWidth: 0.75, borderColor: LINEA, borderRadius: 4, padding: 9, marginBottom: 10 },
  etiqueta: { fontSize: 7.5, color: GRIS, textTransform: "uppercase", marginBottom: 4, fontFamily: "Helvetica-Bold", letterSpacing: 0.4 },
  fuerte: { fontFamily: "Helvetica-Bold" },
  bloque: { marginBottom: 10 },
  thead: { flexDirection: "row", paddingVertical: 5, paddingHorizontal: 6, backgroundColor: "#eaf2fd", borderRadius: 3 },
  fila: { flexDirection: "row", paddingVertical: 5, paddingHorizontal: 6, borderBottomWidth: 0.5, borderBottomColor: LINEA },
  col1: { flex: 1 },
  colN: { width: 40, textAlign: "center" },
  colV: { width: 90, textAlign: "right" },
  resumen: { flexDirection: "row", gap: 12, marginTop: 8 },
  cuenta: { flex: 1, backgroundColor: "#fff1e5", borderRadius: 4, padding: 10 },
  cuentaTit: { fontSize: 8, color: "#b45309", fontFamily: "Helvetica-Bold", textTransform: "uppercase", marginBottom: 4 },
  totales: { width: 200 },
  tFila: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  abonado: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, borderBottomWidth: 0.5, borderBottomColor: LINEA },
  abonadoTxt: { color: NARANJA, fontFamily: "Helvetica-Bold" },
  saldo: { flexDirection: "row", justifyContent: "space-between", marginTop: 4, padding: 8, backgroundColor: AZUL, borderRadius: 4 },
  saldoTxt: { color: "white", fontSize: 12, fontFamily: "Helvetica-Bold" },
  condiciones: { marginTop: 12, padding: 9, borderWidth: 0.75, borderColor: LINEA, borderRadius: 4, color: "#4b5563", fontSize: 8.5, lineHeight: 1.4 },
  pie: { position: "absolute", bottom: 22, left: 36, right: 36, textAlign: "center", fontSize: 7.5, color: "#9ca3af" },
});

export function OrdenServicioPDF({ d }: { d: DatosOrdenServicio }) {
  const o = d.orden;
  const n = d.negocio;
  const nombreMetodo = (m: MetodoPago) => METODOS_PAGO.find((x) => x.valor === m)?.nombre ?? m;
  const abono = Math.min(
    d.abonos.reduce((t, a) => t + a.valor, 0),
    d.total,
  );
  const cobrada = o.etapa === "cobrado";
  const saldo = cobrada ? 0 : d.total - abono;
  const huboReparacion = o.valor_mano_obra > 0 || d.repuestos.length > 0;
  const pagoFinal = cobrada ? d.total - abono : 0;
  const hayCuenta = Boolean(n.cuenta_numero);

  return (
    <Document title={`Orden de servicio ${o.numero} - ${n.nombre}`} author={n.nombre} language="es">
      <Page size="LETTER" style={s.page}>
        <View style={s.header}>
          <View style={s.marca}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {d.logo && <Image src={d.logo} style={s.logo} />}
            <View>
              <Text style={s.negocio}>{n.nombre}</Text>
              <Text style={s.sub}>Servicio técnico de lavadoras y neveras</Text>
              {n.nit && <Text style={s.sub}>NIT / CC {n.nit}</Text>}
              <Text style={s.sub}>
                WhatsApp {formatoTelefono(n.telefono_whatsapp)} · {n.ciudad}
                {n.direccion ? ` · ${n.direccion}` : ""}
              </Text>
            </View>
          </View>
          <View style={s.caja}>
            <Text style={s.cajaTit}>Orden de servicio</Text>
            <Text style={s.cajaNum}>N.º {o.numero}</Text>
          </View>
        </View>

        <View style={s.banda}>
          <Text style={s.bandaTxt}>
            {d.recibo
              ? `Abono recibido: ${formatoCOP(d.recibo.valor)}${d.recibo.metodo === "otro" ? "" : ` (${nombreMetodo(d.recibo.metodo)})`}`
              : cobrada
                ? "Servicio pagado"
                : `Orden de servicio N.º ${o.numero}`}
          </Text>
          <Text style={s.bandaSub}>
            {d.recibo
              ? formatoFechaHora(d.recibo.created_at)
              : cobrada
                ? `Pagado el ${formatoFechaHora(o.fecha_cobro)}`
                : `Generada el ${formatoFechaHora(d.generado.toISOString())}`}
          </Text>
        </View>

        <View style={s.dos}>
          <View style={s.panel}>
            <Text style={s.etiqueta}>Cliente</Text>
            <Text style={s.fuerte}>{d.cliente.nombre}</Text>
            <Text>C.C. {d.cliente.cedula || "________________"}</Text>
            <Text>Tel. {formatoTelefono(d.cliente.telefono_whatsapp)}</Text>
            {(d.cliente.direccion || d.cliente.barrio) && <Text>{[d.cliente.direccion, d.cliente.barrio].filter(Boolean).join(", ")}</Text>}
          </View>
          <View style={s.panel}>
            <Text style={s.etiqueta}>Técnico responsable</Text>
            <Text style={s.fuerte}>{d.tecnico?.nombre ?? "Por asignar"}</Text>
            {d.tecnico?.telefono && <Text>Tel. {formatoTelefono(d.tecnico.telefono)}</Text>}
            {o.fecha_revision && <Text>Revisión: {formatoFechaHora(o.fecha_revision)}</Text>}
          </View>
        </View>

        <View style={s.equipo}>
          <Text style={s.etiqueta}>Equipo</Text>
          <Text style={s.fuerte}>{EQUIPOS[o.tipo_equipo]}</Text>
          {o.diagnostico && (
            <Text style={{ marginTop: 5 }}>
              <Text style={s.fuerte}>Diagnóstico: </Text>
              {o.diagnostico}
            </Text>
          )}
        </View>

        <View style={s.bloque}>
          <View style={s.thead}>
            <Text style={[s.col1, s.fuerte]}>Concepto</Text>
            <Text style={[s.colN, s.fuerte]}>Cant.</Text>
            <Text style={[s.colV, s.fuerte]}>Valor</Text>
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
          {!huboReparacion && (
            <View style={s.fila}>
              <Text style={s.col1}>Revisión técnica a domicilio</Text>
              <Text style={s.colN}>1</Text>
              <Text style={s.colV}>{formatoCOP(o.valor_revision_cobrado)}</Text>
            </View>
          )}
        </View>

        <View style={s.resumen} wrap={false}>
          {cobrada || saldo === 0 ? (
            <View style={{ flex: 1 }} />
          ) : (
          <View style={s.cuenta}>
            <Text style={s.cuentaTit}>Cuenta para transferir</Text>
            {hayCuenta ? (
              <>
                <Text style={[s.fuerte, { fontSize: 11 }]}>
                  {n.cuenta_banco ?? ""}
                  {n.cuenta_tipo ? ` · ${n.cuenta_tipo}` : ""}
                </Text>
                <Text style={[s.fuerte, { fontSize: 13, color: TINTA, marginTop: 2 }]}>{n.cuenta_numero}</Text>
                {n.cuenta_titular && <Text style={{ marginTop: 2 }}>Titular: {n.cuenta_titular}</Text>}
              </>
            ) : (
              <Text>Pregunta por WhatsApp al {formatoTelefono(n.telefono_whatsapp)} los datos para transferir.</Text>
            )}
          </View>
          )}
          <View style={s.totales}>
            <View style={s.tFila}>
              <Text>Valor total</Text>
              <Text style={s.fuerte}>{formatoCOP(d.total)}</Text>
            </View>
            {d.abonos.length > 1 &&
              d.abonos.map((a, i) => (
                <View key={i} style={s.tFila}>
                  <Text style={{ fontSize: 8.5, color: GRIS }}>
                    Abono {formatoFechaCorta(a.created_at)}
                    {a.metodo === "otro" ? "" : ` · ${nombreMetodo(a.metodo)}`}
                  </Text>
                  <Text style={{ fontSize: 8.5, color: GRIS }}>- {formatoCOP(a.valor)}</Text>
                </View>
              ))}
            {d.abonos.length > 0 && (
              <View style={s.abonado}>
                <Text>
                  {d.abonos.length > 1 ? "Total abonado" : `Abono ${formatoFechaCorta(d.abonos[0].created_at)}`}
                </Text>
                <Text style={s.abonadoTxt}>- {formatoCOP(abono)}</Text>
              </View>
            )}
            {cobrada && pagoFinal > 0 && (
              <View style={s.tFila}>
                <Text>
                  {abono > 0 ? "Pago final" : "Pagado"}
                  {o.metodo_pago && o.metodo_pago !== "otro" ? ` · ${nombreMetodo(o.metodo_pago)}` : ""}
                </Text>
                <Text style={s.fuerte}>{formatoCOP(pagoFinal)}</Text>
              </View>
            )}
            <View style={[s.saldo, cobrada ? { backgroundColor: "#0f9d7a" } : {}]}>
              <Text style={s.saldoTxt}>{cobrada ? "Pagado" : "Saldo"}</Text>
              <Text style={s.saldoTxt}>{cobrada ? formatoCOP(d.total) : formatoCOP(saldo)}</Text>
            </View>
          </View>
        </View>

        {n.condiciones_orden && (
          <View style={s.condiciones} wrap={false}>
            <Text style={[s.etiqueta, { marginBottom: 3 }]}>Garantía y condiciones</Text>
            <Text>{n.condiciones_orden}</Text>
          </View>
        )}

      </Page>
    </Document>
  );
}
