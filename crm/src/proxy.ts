import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Todo menos archivos estáticos, íconos, manifest y service worker.
    "/((?!_next/static|_next/image|favicon.ico|apple-icon.png|icon-.*\\.png|logo-.*\\.png|manifest.webmanifest|sw.js|offline.html|\\.well-known).*)",
  ],
};
