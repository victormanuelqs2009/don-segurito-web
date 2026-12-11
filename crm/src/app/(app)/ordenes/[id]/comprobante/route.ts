import { renderToBuffer } from "@react-pdf/renderer";
import { createElement } from "react";
import { NextResponse, type NextRequest } from "next/server";
import { getUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ComprobantePDF, type DatosComprobante } from "@/lib/pdf/comprobante";

export const runtime = "nodejs";

/** Genera el comprobante de servicio en PDF. RLS decide si el usuario puede ver la orden. */
export async function GET(request: NextRequest, ctx: RouteContext<"/ordenes/[id]/comprobante">) {
  const usuario = await getUsuario();
  if (!usuario) return NextResponse.redirect(new URL("/login", request.url));
  const { id } = await ctx.params;
  const supabase = await createClient();

  const [{ data: orden }, { data: repuestos }, { data: negocio }] = await Promise.all([
    supabase.from("ordenes").select("*, clientes(nombre, telefono_whatsapp, direccion, barrio), tecnicos(nombre)").eq("id", id).maybeSingle(),
    supabase.from("orden_repuestos").select("descripcion, cantidad, precio_cliente").eq("orden_id", id).order("created_at"),
    supabase.from("configuracion_negocio").select("nombre, telefono_whatsapp, ciudad, direccion, nota_comprobante, logo_url").eq("id", 1).maybeSingle(),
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

  const datos: DatosComprobante = {
    negocio: {
      nombre: negocio?.nombre ?? "Don Segurito",
      telefono_whatsapp: negocio?.telefono_whatsapp ?? "573226145318",
      ciudad: negocio?.ciudad ?? "Cali, Valle del Cauca",
      direccion: negocio?.direccion ?? null,
      nota_comprobante: negocio?.nota_comprobante ?? null,
    },
    logo,
    orden,
    cliente: orden.clientes,
    tecnico: orden.tecnicos?.nombre ?? null,
    repuestos: repuestos ?? [],
    generado: new Date(),
  };

  const pdf = await renderToBuffer(createElement(ComprobantePDF, { d: datos }) as Parameters<typeof renderToBuffer>[0]);
  const nombre = `comprobante-${orden.numero}-don-segurito.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${request.nextUrl.searchParams.get("descargar") ? "attachment" : "inline"}; filename="${nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
