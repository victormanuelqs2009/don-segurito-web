import { NextResponse, type NextRequest } from "next/server";
import { getUsuario } from "@/lib/auth";
import { generarPdfOrden } from "@/lib/pdf/generar-orden";

export const runtime = "nodejs";

/** Orden de servicio en PDF (cuando el cliente aprueba la reparación). RLS decide quién la ve. */
export async function GET(request: NextRequest, ctx: RouteContext<"/ordenes/[id]/orden-servicio">) {
  const usuario = await getUsuario();
  if (!usuario) return NextResponse.redirect(new URL("/login", request.url));
  const { id } = await ctx.params;
  const r = await generarPdfOrden(id, request.nextUrl.searchParams.get("pago"), request.nextUrl.origin);
  if ("error" in r) return new NextResponse(r.error, { status: r.status });
  return new NextResponse(r.pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${request.nextUrl.searchParams.get("descargar") ? "attachment" : "inline"}; filename="${r.nombre}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
