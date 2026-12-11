"use client";

import { useState } from "react";
import { claseBotonSecundario } from "@/components/ui";

export function CopiarResumen({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      className={claseBotonSecundario}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2500);
        } catch {
          window.prompt("Copia el resumen:", texto);
        }
      }}
    >
      {copiado ? "¡Copiado!" : "Copiar resumen para WhatsApp"}
    </button>
  );
}
