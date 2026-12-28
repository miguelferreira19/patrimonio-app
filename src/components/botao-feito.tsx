"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { marcarFeitos } from "@/lib/actions/insights";

/** O único botão "Feito" da app (prazos e cartas). Só para admin: a ação recusa os outros. */
export function BotaoFeito({ chaves, feito }: { chaves: string[]; feito: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  function alterar() {
    setErro("");
    iniciar(async () => {
      try {
        const resultado = await marcarFeitos(chaves, !feito);
        if (!resultado.ok) setErro(resultado.error);
      } catch {
        setErro("Não foi possível guardar. Tenta novamente.");
      }
    });
  }
  return <div>
    <Button type="button" variant="outline" size="sm" className="min-h-11" disabled={pendente}
      onClick={alterar}>{pendente ? "A guardar" : feito ? "Desfazer" : "Feito"}</Button>
    {erro && <p role="alert" className="mt-2 text-sm text-perda">{erro}</p>}
  </div>;
}
