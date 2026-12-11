import type { Metadata } from "next";
import Link from "next/link";
import { requireUsuario } from "@/lib/auth";
import { Icono } from "@/components/icono";
import { MENU_ADMIN } from "@/lib/menu";
import { nombreDeAcceso } from "@/lib/usuarios";
import { CambiarContrasena } from "./cambiar-contrasena";

export const metadata: Metadata = { title: "Más" };

export default async function MasPage() {
  const usuario = await requireUsuario();

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="font-semibold text-gray-900">{usuario.nombre}</p>
        <p className="text-sm text-gray-500">Usuario: {nombreDeAcceso(usuario.email)}</p>
        <p className="mt-1 inline-block rounded-full bg-marca-claro px-2 py-0.5 text-xs font-medium text-marca">
          {usuario.rol === "admin" ? "Administrador" : "Técnico"}
        </p>
      </div>

      {usuario.rol === "admin" && (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-sm">
          {MENU_ADMIN.map((it) => (
            <li key={it.href}>
              <Link href={it.href} className="flex items-center gap-3 px-4 py-4 text-gray-800 active:bg-gray-50">
                <Icono nombre={it.icono} className="h-5 w-5 text-marca" />
                <span className="flex-1 font-medium">{it.nombre}</span>
                <span className="text-gray-400">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <details className="rounded-2xl bg-white p-4 shadow-sm">
        <summary className="cursor-pointer font-medium text-gray-800">Instalar la app en el celular</summary>
        <div className="mt-3 space-y-2 text-sm text-gray-600">
          <p>
            <b>Android (Chrome):</b> toca los tres puntos ⋮ arriba a la derecha y elige &quot;Instalar aplicación&quot; o
            &quot;Agregar a la pantalla principal&quot;.
          </p>
          <p>
            <b>iPhone (Safari):</b> toca el botón Compartir (cuadro con flecha) y elige &quot;Agregar a inicio&quot;.
          </p>
        </div>
      </details>

      <CambiarContrasena />

      <form action="/auth/salir" method="post">
        <button className="w-full rounded-2xl bg-white px-4 py-4 font-semibold text-rose-600 shadow-sm active:bg-rose-50">
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}
