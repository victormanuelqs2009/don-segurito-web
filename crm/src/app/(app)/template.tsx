/** Cada cambio de menú entra con una transición corta y suave. */
export default function Transicion({ children }: { children: React.ReactNode }) {
  return <div className="animate-entrada">{children}</div>;
}
