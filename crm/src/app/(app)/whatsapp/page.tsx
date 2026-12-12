import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatoFechaCorta, formatoHora, formatoTelefono, hoyBogota, diaBogota } from "@/lib/formato";
import { whatsappConfigurado, webhookConfigurado } from "@/lib/whatsapp";
import type { WaConversacion } from "@/lib/tipos";
import { Avatar, CampoBuscar, EncabezadoPagina, Vacio } from "@/components/ui";
import { EnVivo } from "./en-vivo";

export const metadata: Metadata = { title: "WhatsApp" };

type Fila = WaConversacion & { clientes: { nombre: string } | null; campanas: { nombre: string } | null };

function cuando(iso: string | null) {
  if (!iso) return "";
  return diaBogota(iso) === hoyBogota() ? formatoHora(iso) : formatoFechaCorta(iso);
}

export default async function WhatsAppPage({ searchParams }: PageProps<"/whatsapp">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const supabase = await createClient();

  let consulta = supabase
    .from("wa_conversaciones")
    .select("*, clientes(nombre), campanas(nombre)")
    .order("ultimo_at", { ascending: false, nullsFirst: false })
    .limit(200);
  if (q) {
    const digitos = q.replace(/\D/g, "");
    const texto = q.replace(/[,()%*]/g, " ");
    consulta = digitos.length >= 4 ? consulta.ilike("telefono", `%${digitos}%`) : consulta.or(`nombre.ilike.%${texto}%,usuario.ilike.%${texto}%`);
  }
  const { data: chats } = await consulta.returns<Fila[]>();
  const conectado = whatsappConfigurado() && webhookConfigurado();
  const sinLeer = (chats ?? []).filter((c) => c.no_leidos > 0).length;

  return (
    <div className="mx-auto max-w-2xl">
      <EnVivo tabla="wa_conversaciones" canal="wa-bandeja" />
      <EncabezadoPagina titulo="WhatsApp" subtitulo={sinLeer ? `${sinLeer} chat${sinLeer === 1 ? "" : "s"} sin leer` : "Chats de clientes"} />

      {!conectado && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-bold">WhatsApp todavía no está conectado.</p>
          <p className="mt-1">
            Falta conectar tu número en Kapso y poner las llaves en Vercel
            {!whatsappConfigurado() ? " (KAPSO_API_KEY y KAPSO_PHONE_NUMBER_ID)" : ""}
            {!webhookConfigurado() ? " (KAPSO_WEBHOOK_SECRET)" : ""}. Sigue la guía de instalación, sección G.
          </p>
        </div>
      )}

      <form className="mb-4">
        <CampoBuscar defaultValue={q} placeholder="Buscar por nombre o número" />
      </form>

      {chats && chats.length > 0 ? (
        <ul className="tarjeta divide-y divide-gray-100 overflow-hidden">
          {chats.map((c) => {
            const nombre = c.clientes?.nombre ?? c.nombre ?? (c.telefono ? formatoTelefono(c.telefono) : `@${c.usuario ?? "cliente"}`);
            const nuevo = c.no_leidos > 0;
            return (
              <li key={c.id}>
                <Link href={`/whatsapp/${c.id}`} className="flex min-h-18 items-center gap-3 px-4 py-3 hover:bg-gray-50 active:bg-gray-100">
                  <Avatar nombre={nombre} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <p className={`truncate ${nuevo ? "font-extrabold text-gray-900" : "font-bold text-gray-800"}`}>{nombre}</p>
                      <span className={`ml-auto shrink-0 text-xs tabular-nums ${nuevo ? "font-bold text-[#1fae53]" : "text-gray-500"}`}>{cuando(c.ultimo_at)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p className={`truncate text-sm ${nuevo ? "font-semibold text-gray-800" : "text-gray-500"}`}>{c.ultimo_texto || " "}</p>
                      {nuevo && (
                        <span className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[#1fae53] px-1.5 text-[11px] font-bold text-white tabular-nums">
                          {c.no_leidos}
                        </span>
                      )}
                    </div>
                    {(c.campanas || !c.cliente_id) && (
                      <p className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                        {!c.cliente_id && <span className="rounded-full bg-acento/10 px-2 py-0.5 text-acento-oscuro">Nuevo</span>}
                        {c.campanas && <span className="rounded-full bg-marca-claro px-2 py-0.5 text-marca">{c.campanas.nombre}</span>}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Vacio
          texto={q ? "No hay chats que coincidan." : conectado ? "Aún no han llegado mensajes. Cuando un cliente escriba, aparece aquí." : "Cuando conectes WhatsApp, aquí verás los chats."}
          icono="whatsapp"
        />
      )}
    </div>
  );
}
