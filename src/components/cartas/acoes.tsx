"use client";

import { useState } from "react";
import { BotaoFeito } from "@/components/botao-feito";
import { Button } from "@/components/ui";
import { marcarFeitos } from "@/lib/actions/insights";
import { fmtDate } from "@/lib/format";

const NAO_MARCOU = "A carta saiu, mas não ficou marcada.";
const NAO_SAIU = "A carta não saiu. Atualiza a página e tenta outra vez.";
const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** O ficheiro só conta como saído se o servidor devolveu mesmo um Word: um contrato que entretanto
 *  cessou dá erro ou volta à página da carta. */
export async function obterWord(href: string, obter: typeof fetch = fetch): Promise<{ blob: Blob; nome: string } | null> {
  try {
    const r = await obter(href);
    if (!r.ok || r.headers.get("content-type") !== WORD) return null;
    return { blob: await r.blob(), nome: /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "carta.docx" };
  } catch { return null; }
}

function guardar({ blob, nome }: { blob: Blob; nome: string }) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Marca as cartas que acabaram de sair. Só admin; devolve a mensagem de erro ou "". */
export async function marcarCartas(chaves: string[], isAdmin: boolean, marcar = marcarFeitos): Promise<string> {
  if (!isAdmin || chaves.length === 0) return "";
  try { return (await marcar(chaves, true)).ok ? "" : NAO_MARCOU; }
  catch { return NAO_MARCOU; }
}

/** Descarrega ou imprime, e só depois marca: a marca nunca atrasa nem impede a carta. */
function useCarta(href: string, chaves: string[], isAdmin: boolean) {
  const [erro, setErro] = useState(""), [aGerar, setAGerar] = useState(false);
  const marcar = async () => setErro(await marcarCartas(chaves, isAdmin));
  async function descarregar() {
    setErro(""); setAGerar(true);
    const ficheiro = await obterWord(href);
    setAGerar(false);
    if (!ficheiro) return setErro(NAO_SAIU);
    guardar(ficheiro);
    await marcar();
  }
  const imprimir = () => { setErro(""); window.print(); void marcar(); };
  return { descarregar, imprimir, aGerar, aviso: erro && <p role="alert" className="text-sm text-perda">{erro}</p> };
}

export function AcoesDaCarta({ href, chaves, feitaEm, isAdmin }: {
  href: string; chaves: string[]; feitaEm: string | null; isAdmin: boolean;
}) {
  const { descarregar, imprimir, aGerar, aviso } = useCarta(href, chaves, isAdmin);
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      <Button type="button" className="min-h-11" disabled={aGerar} onClick={descarregar}>
        {aGerar ? "A descarregar" : "Descarregar Word"}</Button>
      <Button type="button" variant="outline" className="min-h-11" onClick={imprimir}>Imprimir</Button>
    </div>
    {feitaEm && <div className="flex flex-wrap items-center gap-3 text-sm text-tinta-2">
      <span>Gerada a {fmtDate(feitaEm)}</span>
      {isAdmin && <BotaoFeito chaves={chaves} feito />}
    </div>}
    {aviso}
  </div>;
}

export function GerarSubidas({ href, chaves, isAdmin }: { href: string; chaves: string[]; isAdmin: boolean }) {
  const { descarregar, aGerar, aviso } = useCarta(href, chaves, isAdmin);
  return <div className="space-y-2">
    <Button type="button" className="min-h-11" disabled={aGerar} onClick={descarregar}>
      {aGerar ? "A gerar" : `Gerar as ${chaves.length} cartas`}</Button>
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
