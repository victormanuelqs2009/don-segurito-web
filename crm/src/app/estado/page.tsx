import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { diagnosticarSupabase } from "@/lib/supabase/diagnostico";

export const metadata: Metadata = { title: "Estado de la configuración" };

/** Página pública de diagnóstico. No muestra llaves, solo si la configuración funciona. */
export default async function EstadoPage() {
  await connection();
  const chequeos = await diagnosticarSupabase();
  const todoOk = chequeos.every((c) => c.ok);

  return (
    <main className="mx-auto max-w-lg px-5 py-10">
      <h1 className="mb-1 text-2xl font-bold text-gray-900">Estado de la configuración</h1>
      <p className={`mb-6 font-medium ${todoOk ? "text-emerald-700" : "text-rose-700"}`}>
        {todoOk ? "Todo bien: la app está conectada con Supabase." : "Hay algo por corregir:"}
      </p>
      <ul className="space-y-3">
        {chequeos.map((c) => (
          <li key={c.titulo} className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="font-semibold text-gray-900">
              {c.ok ? "✅" : "❌"} {c.titulo}
            </p>
            <p className="mt-1 break-words text-sm text-gray-600">{c.detalle}</p>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-gray-500">
        Si cambias variables en Vercel, haz <b>Redeploy</b> para que tomen efecto.
      </p>
      <Link href="/login" className="mt-4 inline-block font-medium text-marca">
        ← Volver al inicio de sesión
      </Link>
    </main>
  );
}
