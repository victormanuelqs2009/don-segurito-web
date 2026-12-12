import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { getUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { totalAlCobrar } from "@/lib/formato";
import { OrdenServicioPDF, type DatosOrdenServicio } from "@/lib/pdf/orden-servicio";

export const runtime = "nodejs";

/** Orden de servicio en PDF (cuando el cliente aprueba la reparación). RLS decide quién la ve. */
export async function GET(request: NextRequest, ctx: RouteContext<"/ordenes/[id]/orden-servicio">) {
  const usuario = await getUsuario();
  if (!usuario) return NextResponse.redirect(new URL("/login", request.url));
  const { id } = await ctx.params;
  const supabase = await createClient();

  const pagoId = request.nextUrl.searchParams.get("pago");
  const [{ data: orden }, { data: repuestos }, { data: negocio }, { data: pagos }] = await Promise.all([
    supabase
      .from("ordenes")
      .select("*, clientes(nombre, cedula, telefono_whatsapp, direccion, barrio), tecnicos(nombre, cedula, telefono)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("orden_repuestos").select("descripcion, cantidad, precio_cliente").eq("orden_id", id).order("created_at"),
    supabase
      .from("configuracion_negocio")
      .select("nombre, nit, telefono_whatsapp, ciudad, direccion, logo_url, cuenta_banco, cuenta_tipo, cuenta_numero, cuenta_titular, cuenta_documento, condiciones_orden")
      .eq("id", 1)
      .maybeSingle(),
    supabase.from("orden_pagos").select("id, valor, metodo, created_at").eq("orden_id", id).order("created_at"),
  ]);
  if (!orden || !orden.clientes) return new NextResponse("Orden no encontrada", { status: 404 });

  let logo: Buffer | null = null;
  try {
    const url = new URL(negocio?.logo_url || "/logo-don-segurito.png", request.nextUrl.origin);
    const r = await fetch(url, { cache: "force-cache" });
    if (r.ok) logo = Buffer.from(await r.arrayBuffer());
  } catch {
    logo = null;
  }

  // Recibo de un abono: solo cuentan los abonos hasta ese.
  const todos = pagos ?? [];
  const corte = pagoId ? todos.findIndex((p) => p.id === pagoId) : -1;
  if (pagoId && corte < 0) return new NextResponse("Abono no encontrado", { status: 404 });
  const abonos = corte >= 0 ? todos.slice(0, corte + 1) : todos;
  const recibo = corte >= 0 ? todos[corte] : null;

  const datos: DatosOrdenServicio = {
    negocio: {
      nombre: negocio?.nombre ?? "Don Segurito",
      nit: negocio?.nit ?? null,
      telefono_whatsapp: negocio?.telefono_whatsapp ?? "573226145318",
      ciudad: negocio?.ciudad ?? "Cali, Valle del Cauca",
      direccion: negocio?.direccion ?? null,
      cuenta_banco: negocio?.cuenta_banco ?? null,
      cuenta_tipo: negocio?.cuenta_tipo ?? null,
      cuenta_numero: negocio?.cuenta_numero ?? null,
      cuenta_titular: negocio?.cuenta_titular ?? null,
      cuenta_documento: negocio?.cuenta_documento ?? null,
      condiciones_orden: negocio?.condiciones_orden ?? null,
    },
    logo,
    orden,
    total: orden.etapa === "cobrado" ? orden.total_cobrado : totalAlCobrar(orden),
    abonos,
    recibo,
    cliente: orden.clientes,
    tecnico: orden.tecnicos ?? null,
    repuestos: repuestos ?? [],
    generado: new Date(),
  };

  const pdf = await renderToBuffer(createElement(OrdenServicioPDF, { d: datos }) as Parameters<typeof renderToBuffer>[0]);
  const nombre = recibo ? `abono-${orden.numero}-${corte + 1}-don-segurito.pdf` : `orden-servicio-${orden.numero}-don-segurito.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${request.nextUrl.searchParams.get("descargar") ? "attachment" : "inline"}; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
