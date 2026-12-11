import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { RegistrarServiceWorker } from "@/components/registrar-sw";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Don Segurito CRM", template: "%s · Don Segurito" },
  description: "Gestión de clientes, órdenes y agenda de Don Segurito Servicio Técnico",
  applicationName: "Don Segurito",
  appleWebApp: { capable: true, title: "Don Segurito", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#1d5fa8",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-CO" className={`${geist.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        {children}
        <RegistrarServiceWorker />
      </body>
    </html>
  );
}
