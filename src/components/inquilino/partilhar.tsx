"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { partilharTexto } from "./dados";

/** N.º 31: partilha o resumo já escrito no servidor. */
export function Partilhar({ titulo, texto }: { titulo: string; texto: string }) {
  const [resultado, setResultado] = useState<Awaited<ReturnType<typeof partilharTexto>>>();
  async function partilhar() {
    setResultado(undefined);
    setResultado(await partilharTexto(navigator, titulo, texto));
  }
  return <div className="space-y-2">
    <Button type="button" variant="outline" className="min-h-11" onClick={partilhar}>Partilhar</Button>
    <p role="status" className="text-sm text-tinta-2">
      {resultado === "copiado" ? "Resumo copiado." : resultado === "mostrar" ? "Copia o resumo abaixo." : ""}
    </p>
    {resultado === "mostrar" && <pre className="select-all whitespace-pre-wrap rounded-2xl bg-carta p-3 font-sans text-sm">{texto}</pre>}
  </div>;
}
