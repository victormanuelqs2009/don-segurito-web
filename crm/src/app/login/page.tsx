import type { Metadata } from "next";
import Image from "next/image";
import { FormularioLogin } from "./formulario";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-6 py-10">
      <div className="w-full max-w-sm">
        <Image
          src="/logo-don-segurito.png"
          alt="Don Segurito Servicio Técnico"
          width={540}
          height={500}
          priority
          className="mx-auto mb-6 h-auto w-56"
        />
        <h1 className="mb-1 text-center text-xl font-bold text-gray-900">Bienvenido</h1>
        <p className="mb-6 text-center text-sm text-gray-500">Entra con el usuario y la contraseña que te dio el administrador.</p>
        <FormularioLogin />
        <p className="mt-6 text-center text-xs text-gray-400">
          ¿Problemas para entrar? <a href="/estado" className="underline">Revisar configuración</a>
        </p>
      </div>
    </main>
  );
}
