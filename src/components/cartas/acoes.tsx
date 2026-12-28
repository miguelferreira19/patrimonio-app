"use client";

import { useState } from "react";
import { BotaoFeito } from "@/components/botao-feito";
import { Button, buttonClass } from "@/components/ui";
import { marcarFeitos } from "@/lib/actions/insights";
import { fmtDate } from "@/lib/format";

const NAO_MARCOU = "A carta saiu, mas não ficou marcada.";

/** Marca as cartas que acabaram de sair. Só admin; devolve a mensagem de erro ou "". */
export async function marcarCartas(chaves: string[], isAdmin: boolean, marcar = marcarFeitos): Promise<string> {
  if (!isAdmin || chaves.length === 0) return "";
  try { return (await marcar(chaves, true)).ok ? "" : NAO_MARCOU; }
  catch { return NAO_MARCOU; }
}

/** Não bloqueia a carta: a marca segue em paralelo com a descarga ou a impressão. */
function useMarca(chaves: string[], isAdmin: boolean) {
  const [erro, setErro] = useState("");
  const marcar = () => { setErro(""); void marcarCartas(chaves, isAdmin).then(setErro); };
  return { marcar, aviso: erro && <p role="alert" className="text-sm text-perda">{erro}</p> };
}

export function AcoesDaCarta({ href, chaves, feitaEm, isAdmin }: {
  href: string; chaves: string[]; feitaEm: string | null; isAdmin: boolean;
}) {
  const { marcar, aviso } = useMarca(chaves, isAdmin);
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      <a href={href} download onClick={marcar} className={buttonClass({ className: "min-h-11" })}>Descarregar Word</a>
      <Button type="button" variant="outline" className="min-h-11"
        onClick={() => { marcar(); window.print(); }}>Imprimir</Button>
    </div>
    {feitaEm && <div className="flex flex-wrap items-center gap-3 text-sm text-tinta-2">
      <span>Gerada a {fmtDate(feitaEm)}</span>
      {isAdmin && <BotaoFeito chaves={chaves} feito />}
    </div>}
    {aviso}
  </div>;
}

export function GerarSubidas({ href, chaves, isAdmin }: { href: string; chaves: string[]; isAdmin: boolean }) {
  const { marcar, aviso } = useMarca(chaves, isAdmin);
  return <div className="space-y-2">
    <a href={href} download onClick={marcar} className={buttonClass({ className: "min-h-11" })}>
      Gerar as {chaves.length} cartas
    </a>
    {aviso}
  </div>;
}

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
