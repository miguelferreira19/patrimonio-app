// Uma linha de documento: título legível, detalhe pequeno e a ação. Sem hooks.
import type { ReactNode } from "react";

export function LinhaDocumento({ nome, titulo, url, detalhe, repetido, acao }: {
  nome: string;
  titulo: string;
  url: string | null;
  detalhe: string;
  repetido: boolean;
  acao?: ReactNode;
}) {
  const classes = "flex min-h-11 items-center text-[15px] font-semibold text-tinta [overflow-wrap:anywhere]";
  return (
    <li className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        {url ? (
          <a href={url} title={nome} target="_blank" rel="noopener noreferrer" className={`${classes} hover:underline`}>{titulo}</a>
        ) : (
          <span title={nome} className={classes}>{titulo}</span>
        )}
        {repetido && <p className="text-xs text-tinta-2 [overflow-wrap:anywhere]">{nome}</p>}
        {detalhe && <p className="text-xs text-tinta-3 [overflow-wrap:anywhere]">{detalhe}</p>}
        {!url && <p className="text-xs text-tinta-2">Não abriu. Atualiza a página.</p>}
      </div>
      {acao}
    </li>
  );
}
