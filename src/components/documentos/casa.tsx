// A vista de uma casa (`/arquivo?fracao=`) e a dos documentos sem casa (`?fracao=geral`, admin).
import Link from "next/link";
import { Lede, Seccao } from "@/components/kit";
import { normalizarMorada, nomeDaFracao } from "@/lib/portfolio/predios";
import type { Ativo } from "@/lib/portfolio/snapshot";
import { CartasDaCasa } from "./cartas-da-casa";
import { Carregar, type FracaoOpcao } from "@/components/documentos/carregar";
import { ListaDocumentos, type DocumentoArquivado } from "./lista";
import { ordenarDocs } from "./modelo";

export const ERRO_DO_ARQUIVO = "Não foi possível abrir o arquivo. Atualiza a página para tentar outra vez.";
const MOLDURA = "mx-auto w-full max-w-2xl space-y-6";

function Voltar() {
  return <Link href="/arquivo" className="inline-flex min-h-11 items-center text-sm font-semibold text-tinta-2 hover:text-tinta">‹ Documentos</Link>;
}

function Cartao({ docs, isAdmin }: { docs: DocumentoArquivado[]; isAdmin: boolean }) {
  return <div className="rounded-[20px] bg-carta px-4"><ListaDocumentos docs={ordenarDocs(docs)} isAdmin={isAdmin} /></div>;
}

export function VistaDaCasa({ ativo, docs, hoje, isAdmin, erro }: {
  ativo: Ativo; docs: DocumentoArquivado[]; hoje: string; isAdmin: boolean; erro: boolean;
}) {
  const { property } = ativo;
  const nome = nomeDaFracao(property), matriz = property.matriz_article?.trim() ? property.matriz_article : null;
  return (
    <div className={MOLDURA}>
      <div>
        <Voltar />
        <Lede title={<span className="[overflow-wrap:anywhere]">{nome}</span>}>{normalizarMorada(property.address)}</Lede>
        <Link href={`/fracoes/${property.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold underline">Abrir a ficha</Link>
      </div>
      {erro ? <p className="vazio">{ERRO_DO_ARQUIVO}</p> : <>
        {!matriz ? <p className="vazio">Falta o artigo matricial na ficha para guardar documentos.</p>
          : docs.length === 0 ? <p className="vazio">Ainda não há documentos.</p>
          : <Cartao docs={docs} isAdmin={isAdmin} />}
        {isAdmin && matriz && <Carregar fracoes={[{ matriz, label: nome }]} destino={{ matriz, label: nome }} />}
      </>}
      <CartasDaCasa ativo={ativo} hoje={hoje} />
    </div>
  );
}

/** `gerais` e `orfaos` (artigos que nenhuma casa tem), cada artigo com o seu título. */
export function VistaGeral({ gerais, orfaos, fracoes, erro }: {
  gerais: DocumentoArquivado[]; orfaos: DocumentoArquivado[]; fracoes: FracaoOpcao[]; erro: boolean;
}) {
  const artigos = [...new Set(orfaos.map((d) => d.escopo))].sort();
  return (
    <div className={MOLDURA}>
      <div><Voltar /><Lede title="Geral">Documentos sem casa. Só a administração vê.</Lede></div>
      {erro ? <p className="vazio">{ERRO_DO_ARQUIVO}</p> : <>
        {gerais.length + orfaos.length === 0 && <p className="vazio">Ainda não há documentos.</p>}
        {gerais.length > 0 && <Cartao docs={gerais} isAdmin />}
        {artigos.map((artigo) => <Seccao key={artigo} titulo={`Artigo ${artigo}`} className="[overflow-wrap:anywhere]">
          <Cartao docs={orfaos.filter((d) => d.escopo === artigo)} isAdmin />
        </Seccao>)}
        <Carregar fracoes={fracoes} />
      </>}
    </div>
  );
}
