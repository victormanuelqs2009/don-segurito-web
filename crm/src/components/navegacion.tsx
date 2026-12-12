"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import type { Rol } from "@/lib/tipos";
import { Icono } from "./icono";
import { MENU_ADMIN as ADMIN, MENU_PRINCIPAL as PRINCIPALES } from "@/lib/menu";

function activo(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

/** Puntito que late mientras carga el menú tocado (si la precarga no alcanzó). */
function Pendiente({ className = "" }: { className?: string }) {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={`rounded-full bg-acento transition-opacity ${pending ? "animate-pulse opacity-100" : "opacity-0"} ${className}`} />;
}

/** Barra inferior en el celular. */
export function BarraInferior({ rol }: { rol: Rol }) {
  const path = usePathname();
  // El admin tiene WhatsApp a un toque; el resto de "Negocio" queda en "Más".
  const enBarra = rol === "admin" ? ADMIN.filter((a) => a.href === "/whatsapp") : [];
  const items = [...PRINCIPALES, ...enBarra, { href: "/mas", nombre: "Más", icono: "mas" }];
  return (
    <nav
      aria-label="Menú principal"
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-gray-200/80 bg-white/95 shadow-[0_-4px_16px_-8px_rgb(16_24_40/0.12)] backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto flex max-w-lg px-1">
        {items.map((it) => {
          const on = activo(path, it.href) || (it.href === "/mas" && ADMIN.some((a) => !enBarra.includes(a) && activo(path, a.href)));
          return (
            <li key={it.href} className="flex-1">
              <Link
                href={it.href}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] ${on ? "font-bold text-marca" : "font-medium text-gray-500"}`}
                aria-current={on ? "page" : undefined}
              >
                <span className={`grid h-8 w-14 place-items-center rounded-full transition-colors ${on ? "bg-marca-claro" : ""}`}>
                  <Icono nombre={it.icono} className="h-[22px] w-[22px]" grosor={on ? 2.1 : 1.8} />
                </span>
                {it.nombre}
                <Pendiente className="absolute top-2 right-[calc(50%-22px)] h-2 w-2" />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Menú lateral en computador/tablet (fondo azul noche). */
export function MenuLateral({ rol }: { rol: Rol }) {
  const path = usePathname();
  const grupos = [
    { titulo: "Operación", items: PRINCIPALES },
    ...(rol === "admin" ? [{ titulo: "Negocio", items: ADMIN }] : []),
  ];
  return (
    <nav aria-label="Menú principal" className="space-y-6">
      {grupos.map((g) => (
        <div key={g.titulo}>
          <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-wider text-white/45">{g.titulo}</p>
          <ul className="space-y-1">
            {g.items.map((it) => {
              const on = activo(path, it.href);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    aria-current={on ? "page" : undefined}
                    className={`relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm ${on ? "bg-white/12 font-semibold text-white" : "font-medium text-white/70 hover:bg-white/6 hover:text-white"}`}
                  >
                    {on && <span className="absolute top-2.5 bottom-2.5 -left-4 w-1 rounded-r-full bg-acento" />}
                    <Icono nombre={it.icono} className="h-5 w-5" grosor={on ? 2 : 1.8} />
                    {it.nombre}
                    <Pendiente className="ml-auto h-2 w-2" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
