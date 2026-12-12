"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

export function CopiarMensagem({ texto }: { texto: string }) {
  const [mensagem, setMensagem] = useState("");
  return <div className="space-y-2">
    <Button type="button" variant="outline" onClick={async () => {
      try { await navigator.clipboard.writeText(texto); setMensagem("Mensagem copiada"); }
      catch { setMensagem("Não foi possível copiar. Seleciona o texto em Detalhes."); }
    }}>Copiar mensagem</Button>
    {mensagem && <div role="status" className="text-sm text-tinta-2">{mensagem}</div>}
    <details><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">Detalhes</summary>
      <p className="select-text text-base text-tinta-2">{texto}</p>
    </details>
  </div>;
}
