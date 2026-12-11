"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Rol } from "@/lib/tipos";
import { Icono } from "./icono";
import { MENU_ADMIN as ADMIN, MENU_PRINCIPAL as PRINCIPALES } from "@/lib/menu";

function activo(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

/** Barra inferior en el celular. */
export function BarraInferior() {
  const path = usePathname();
  const items = [...PRINCIPALES, { href: "/mas", nombre: "Más", icono: "mas" }];
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white md:hidden">
      <ul className="mx-auto flex max-w-lg">
        {items.map((it) => {
          const on = activo(path, it.href) || (it.href === "/mas" && ADMIN.some((a) => activo(path, a.href)));
          return (
            <li key={it.href} className="flex-1">
              <Link
                href={it.href}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${on ? "text-marca" : "text-gray-500"}`}
                aria-current={on ? "page" : undefined}
              >
                <Icono nombre={it.icono} />
                {it.nombre}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Menú lateral en computador/tablet. */
export function MenuLateral({ rol }: { rol: Rol }) {
  const path = usePathname();
  const items = [...PRINCIPALES, ...(rol === "admin" ? ADMIN : [])];
  return (
    <nav className="space-y-1">
      {items.map((it) => {
        const on = activo(path, it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${on ? "bg-marca-claro text-marca" : "text-gray-600 hover:bg-gray-100"}`}
          >
            <Icono nombre={it.icono} className="h-5 w-5" />
            {it.nombre}
          </Link>
        );
      })}
    </nav>
  );
}

