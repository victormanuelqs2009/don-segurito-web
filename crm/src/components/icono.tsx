// Íconos simples (trazos SVG) para no depender de librerías.
const ICONOS: Record<string, string> = {
  inicio: "M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10",
  ordenes: "M8 4h8l1 2h3v15H4V6h3l1-2Zm0 7h8m-8 4h5",
  agenda: "M4 6h16v14H4zM4 10h16M8 3v4m8-4v4",
  clientes: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-6 9a6 6 0 0 1 12 0m2-9a3 3 0 1 0 0-6m2 15a5 5 0 0 0-3-4.6",
  mas: "M4 7h16M4 12h16M4 17h16",
  finanzas: "M4 20V10m6 10V4m6 16v-7m4 7H2",
  comisiones: "M12 3v18m4-14H10a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H7",
  admin: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
};

export function Icono({ nombre, className = "h-6 w-6" }: { nombre: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={ICONOS[nombre]} />
    </svg>
  );
}
