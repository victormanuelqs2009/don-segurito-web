import type { Metadata } from "next";
import Link from "next/link";
import { requireUsuario } from "@/lib/auth";
import { Icono } from "@/components/icono";
import { MENU_ADMIN } from "@/lib/menu";
import { Avatar } from "@/components/ui";
import { nombreDeAcceso } from "@/lib/usuarios";
import { CambiarContrasena } from "./cambiar-contrasena";

export const metadata: Metadata = { title: "Más" };

export default async function MasPage() {
  const usuario = await requireUsuario();

  const esAdmin = usuario.rol === "admin";

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <h1 className="text-2xl font-extrabold text-gray-900">Mi cuenta</h1>
      <div className="tarjeta flex items-center gap-4 p-4">
        <Avatar nombre={usuario.nombre} className="h-14 w-14 text-lg" />
        <div className="min-w-0">
          <p className="truncate text-lg font-bold text-gray-900">{usuario.nombre}</p>
          <p className="truncate text-sm text-gray-500">Usuario: {nombreDeAcceso(usuario.email)}</p>
          <p className="mt-1 inline-block rounded-full bg-marca-claro px-2.5 py-0.5 text-xs font-bold text-marca">
            {esAdmin ? "Administrador" : "Técnico"}
          </p>
        </div>
      </div>

      {esAdmin && (
        <section>
          <h2 className="mb-2 px-1 text-[13px] font-bold uppercase tracking-wider text-gray-500">Negocio</h2>
          <ul className="tarjeta divide-y divide-gray-100 overflow-hidden">
            {MENU_ADMIN.map((it) => (
              <li key={it.href}>
                <Link href={it.href} className="flex min-h-16 items-center gap-3 px-4 py-3 text-gray-800 hover:bg-gray-50 active:bg-gray-100">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-marca-claro text-marca">
                    <Icono nombre={it.icono} className="h-5 w-5" />
                  </span>
                  <span className="flex-1 font-semibold">{it.nombre}</span>
                  <Icono nombre="derecha" className="h-5 w-5 text-gray-400" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="tarjeta group overflow-hidden">
        <summary className="sin-flecha flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3 font-semibold text-gray-800 hover:bg-gray-50">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-acento-claro text-acento-oscuro">
            <Icono nombre="instalar" className="h-5 w-5" />
          </span>
          <span className="flex-1">Instalar la app en el celular</span>
          <Icono nombre="derecha" className="h-5 w-5 text-gray-400 transition-transform group-open:rotate-90" />
        </summary>
        <div className="space-y-2 border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
          <p>
            <b className="text-gray-800">Android (Chrome):</b> toca los tres puntos ⋮ arriba a la derecha y elige &quot;Instalar
            aplicación&quot; o &quot;Agregar a la pantalla principal&quot;.
          </p>
          <p>
            <b className="text-gray-800">iPhone (Safari):</b> toca el botón Compartir (cuadro con flecha) y elige &quot;Agregar a
            inicio&quot;.
          </p>
        </div>
      </details>

      <CambiarContrasena />

      <form action="/auth/salir" method="post">
        <button className="tarjeta flex min-h-14 w-full items-center justify-center gap-2 px-4 font-bold text-rose-700 hover:bg-rose-50">
          <Icono nombre="salir" className="h-5 w-5" />
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}
