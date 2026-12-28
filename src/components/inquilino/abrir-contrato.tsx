import Link from "next/link";
import type { ContratoNoArquivo } from "./dados";

export type LinhaDoArquivo = { id: string; fracaoId: string; fracao: string | null; resultado: ContratoNoArquivo };

const CLASSE = "flex min-h-14 min-w-0 flex-wrap items-center gap-x-1 py-2 text-base font-semibold text-tinta [overflow-wrap:anywhere]";

/** N.º 37: uma linha por contrato ativo, a dizer o que há no arquivo. */
export function AbrirContrato({ linha: { fracaoId, fracao, resultado } }: { linha: LinhaDoArquivo }) {
  const sufixo = fracao ? ` · ${fracao}` : "";
  if (resultado.tipo === "abrir") return <a href={resultado.url} target="_blank" rel="noopener noreferrer" className={CLASSE}>
    Abrir contrato{sufixo}
  </a>;
  if (resultado.tipo === "indisponivel") return <p className={CLASSE}>Arquivo indisponível{sufixo}</p>;
  return <Link href={`/arquivo?fracao=${fracaoId}`} className={CLASSE}>
    {resultado.tipo === "ver" ? "Ver documentos" : "Sem contrato no arquivo"}{sufixo}
  </Link>;
}
