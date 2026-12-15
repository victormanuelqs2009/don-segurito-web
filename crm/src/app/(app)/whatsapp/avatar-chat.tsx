"use client";

import { useState } from "react";
import { Icono } from "@/components/icono";

/** Colores de fondo para las iniciales (como los contactos sin foto en WhatsApp). */
const COLORES = ["#0f766e", "#1d4ed8", "#7c3aed", "#be185d", "#b45309", "#15803d", "#0369a1", "#9333ea", "#c2410c", "#4d7c0f"];

function colorDe(semilla: string): string {
  let h = 0;
  for (const c of semilla) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORES[h % COLORES.length];
}

/** Iniciales solo con letras o números (sin comillas, emojis ni "+57"). */
function inicialesChat(nombre: string): string {
  const partes = nombre
    .replace(/^@/, "")
    .split(/[\s._-]+/)
    .map((p) => p.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((p) => /\p{L}/u.test(p));
  if (partes.length === 0) return "";
  return ((partes[0][0] ?? "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase();
}

/**
 * Avatar de un chat: la foto que el equipo le puso o, si no hay, las
 * iniciales en un color fijo por contacto. WhatsApp no entrega la foto de perfil.
 */
export function AvatarChat({ id, nombre, foto, className = "h-12 w-12 text-sm" }: { id: string; nombre: string; foto?: string | null; className?: string }) {
  const [fallo, setFallo] = useState<string | null>(null);
  const ini = inicialesChat(nombre);
  if (foto && fallo !== foto) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={foto} alt="" loading="lazy" onError={() => setFallo(foto)} className={`shrink-0 rounded-full bg-gray-200 object-cover ${className}`} />
    );
  }
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-bold text-white ${className}`} style={{ background: colorDe(id) }}>
      {ini || <Icono nombre="usuario" className="h-1/2 w-1/2" />}
    </span>
  );
}
