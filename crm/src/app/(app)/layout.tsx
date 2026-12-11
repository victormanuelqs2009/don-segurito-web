import Image from "next/image";
import Link from "next/link";
import { requireUsuario } from "@/lib/auth";
import { BarraInferior, MenuLateral } from "@/components/navegacion";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const usuario = await requireUsuario();

  return (
    <div className="min-h-screen md:flex">
      {/* Menú lateral (pantallas medianas en adelante) */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-gray-200 bg-white p-4 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2">
          <Image src="/icon-192.png" alt="" width={40} height={40} className="rounded-lg" />
          <span className="font-bold text-gray-900">Don Segurito</span>
        </Link>
        <MenuLateral rol={usuario.rol} />
        <div className="mt-auto border-t border-gray-100 pt-4 text-sm">
          <p className="font-medium text-gray-900">{usuario.nombre}</p>
          <p className="mb-3 text-xs text-gray-500">{usuario.rol === "admin" ? "Administrador" : "Técnico"}</p>
          <form action="/auth/salir" method="post">
            <button className="text-sm font-medium text-rose-600">Cerrar sesión</button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Encabezado (celular) */}
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-gray-200 bg-white/95 px-4 py-2.5 backdrop-blur md:hidden">
          <Image src="/icon-192.png" alt="" width={32} height={32} className="rounded-md" />
          <span className="font-bold text-gray-900">Don Segurito</span>
          <span className="ml-auto truncate text-xs text-gray-500">{usuario.nombre}</span>
        </header>
        <main className="pb-barra mx-auto max-w-[1800px] px-4 py-4 md:px-8 md:py-8 md:pb-8">{children}</main>
      </div>

      <BarraInferior />
    </div>
  );
}
