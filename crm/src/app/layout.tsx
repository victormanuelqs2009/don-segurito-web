import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { RegistrarServiceWorker } from "@/components/registrar-sw";
import { ModoApp } from "@/components/modo-app";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Don Segurito CRM", template: "%s · Don Segurito" },
  description: "Gestión de contactos, órdenes y agenda de Don Segurito Servicio Técnico",
  applicationName: "Don Segurito",
  appleWebApp: { capable: true, title: "Don Segurito", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0c1f3d",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  // Como una app: sin zoom con dos dedos ni doble toque.
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CO" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        {children}
        <RegistrarServiceWorker />
        <ModoApp />
      </body>
    </html>
  );
}
