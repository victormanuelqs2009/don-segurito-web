import Image from "next/image";
import Link from "next/link";
import { requireUsuario } from "@/lib/auth";
import { BarraInferior, MenuLateral } from "@/components/navegacion";
import { Icono } from "@/components/icono";
import { Avatar } from "@/components/ui";
import { TirarParaActualizar } from "@/components/tirar-para-actualizar";
import { AvisoInstalar } from "@/components/instalar-app";

function Marca({ claro }: { claro?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-sm">
        <Image src="/icon-192.png" alt="" width={40} height={40} priority className="h-9 w-9" />
      </span>
      <span className="leading-tight">
        <span className={`block text-[15px] font-extrabold ${claro ? "text-white" : "text-gray-900"}`}>Don Segurito</span>
        <span className={`block text-[11px] font-medium ${claro ? "text-white/60" : "text-gray-500"}`}>Servicio técnico</span>
      </span>
    </span>
  );
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const usuario = await requireUsuario();
  const rol = usuario.rol === "admin" ? "Administrador" : "Técnico";

  return (
    <div className="min-h-screen md:flex">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">
        Saltar al contenido
      </a>

      {/* Menú lateral (tablet y computador) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-tinta px-4 py-5 text-white md:flex">
        <Link href="/" className="mb-7 rounded-xl px-1">
          <Marca claro />
        </Link>
        <MenuLateral rol={usuario.rol} />
        <div className="mt-auto flex items-center gap-3 rounded-2xl bg-white/6 p-3">
          <Avatar nombre={usuario.nombre} className="h-10 w-10 text-sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{usuario.nombre}</p>
            <p className="text-xs text-white/60">{rol}</p>
          </div>
          <form action="/auth/salir" method="post">
            <button aria-label="Cerrar sesión" title="Cerrar sesión" className="grid h-10 w-10 place-items-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white">
              <Icono nombre="salir" className="h-5 w-5" />
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Encabezado (celular) */}
        <header className="safe-top sticky top-0 z-20 bg-tinta text-white shadow-[0_4px_16px_-8px_rgb(12_31_61/0.5)] md:hidden">
          <div className="flex h-14 items-center gap-3 px-4">
            <Link href="/" aria-label="Inicio">
              <Marca claro />
            </Link>
            <Link href="/mas" aria-label={`Mi cuenta: ${usuario.nombre}`} className="ml-auto rounded-full">
              <Avatar nombre={usuario.nombre} className="h-9 w-9 text-xs ring-2 ring-white/20" />
            </Link>
          </div>
        </header>
        <main id="contenido" className="pb-barra mx-auto max-w-[1800px] px-4 pt-5 md:px-8 md:py-8 md:pb-10">
          <AvisoInstalar />
          {children}
        </main>
      </div>

      <BarraInferior rol={usuario.rol} />
      <TirarParaActualizar />
    </div>
  );
}
