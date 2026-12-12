import { NextResponse, type NextRequest } from "next/server";

/** El comprobante se unificó con la orden de servicio: los enlaces viejos llevan a la orden. */
export async function GET(request: NextRequest, ctx: RouteContext<"/ordenes/[id]/comprobante">) {
  const { id } = await ctx.params;
  return NextResponse.redirect(new URL(`/ordenes/${id}/orden-servicio${request.nextUrl.search}`, request.url));
}
