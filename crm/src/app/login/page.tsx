import type { Metadata } from "next";
import Image from "next/image";
import { FormularioLogin } from "./formulario";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[1.1fr_1fr]">
      {/* Panel de marca (computador) */}
      <section className="relative hidden overflow-hidden bg-tinta lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div aria-hidden className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-marca/40 blur-3xl" />
        <div aria-hidden className="absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-acento/25 blur-3xl" />
        <p className="relative text-sm font-semibold tracking-wider text-white/60 uppercase">CRM interno</p>
        <div className="relative mx-auto w-full max-w-md rounded-[2rem] bg-white p-8 shadow-lg">
          <Image src="/logo-don-segurito.png" alt="Don Segurito Servicio Técnico" width={540} height={500} priority className="h-auto w-full" />
        </div>
        <p className="relative max-w-md text-lg font-medium text-white/80">
          Leads, órdenes, agenda y finanzas del servicio técnico en un solo lugar.
        </p>
      </section>

      {/* Formulario */}
      <section className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-sm">
          <Image
            src="/logo-don-segurito.png"
            alt="Don Segurito Servicio Técnico"
            width={540}
            height={500}
            priority
            className="mx-auto mb-8 h-auto w-52 lg:hidden"
          />
          <h1 className="mb-1 text-2xl font-extrabold text-gray-900">Bienvenido</h1>
          <p className="mb-7 text-sm text-gray-500">Entra con el usuario y la contraseña que te dio el administrador.</p>
          <FormularioLogin />
          <p className="mt-8 text-center text-xs text-gray-500">
            ¿Problemas para entrar?{" "}
            <a href="/estado" className="font-semibold text-marca underline-offset-2 hover:underline">
              Revisar configuración
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}
