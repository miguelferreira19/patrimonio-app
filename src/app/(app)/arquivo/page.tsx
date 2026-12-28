// DOCUMENTOS: uma lista por casa. Com `?fracao=` mostra uma casa (ou, com `geral`, o que
// não tem casa, só admin).
import { notFound } from "next/navigation";
import { ArquivoLista } from "@/components/documentos/arquivo-lista";
import { Carregar } from "@/components/documentos/carregar";
import { ERRO_DO_ARQUIVO, VistaDaCasa, VistaGeral } from "@/components/documentos/casa";
import { lerArquivo } from "@/components/documentos/lista";
import { agruparPorCasa, casasDoSnapshot } from "@/components/documentos/modelo";
import { Lede } from "@/components/kit";
import { getSession } from "@/lib/data";
import { GERAL, escopoSeguro } from "@/lib/documentos";
import { getSnapshot, getSnapshotLeve } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export default async function Arquivo({ searchParams }: { searchParams: Promise<{ fracao?: string }> }) {
  const [{ fracao }, { supabase, isAdmin }] = await Promise.all([searchParams, getSession()]);
  if (fracao === GERAL && !isAdmin) notFound();
  // Uma casa precisa do histórico para saber que cartas se aplicam; a lista não.
  const [snap, arquivo] = await Promise.all([fracao ? getSnapshot() : getSnapshotLeve(), lerArquivo(supabase)]);
  const casas = casasDoSnapshot(snap);
  const fracoes = casas.map((c) => ({ matriz: c.matriz, label: c.completo }));

  if (fracao === GERAL) {
    const comCasa = new Set(casas.map((c) => escopoSeguro(c.matriz)));
    return <VistaGeral fracoes={fracoes} erro={arquivo.erro}
      gerais={arquivo.docs.filter((d) => d.escopo === GERAL)}
      orfaos={arquivo.docs.filter((d) => d.escopo !== GERAL && !comCasa.has(d.escopo))} />;
  }
  if (fracao) {
    const ativo = snap.ativos.find((a) => a.property.id === fracao);
    if (!ativo) notFound();
    const matriz = ativo.property.matriz_article?.trim();
    return <VistaDaCasa ativo={ativo} hoje={snap.hoje} isAdmin={isAdmin} erro={arquivo.erro}
      docs={matriz ? arquivo.docs.filter((d) => d.escopo === escopoSeguro(matriz)) : []} />;
  }

  const grupos = agruparPorCasa(arquivo.docs, casas, isAdmin);
  const n = grupos.reduce((s, g) => s + g.docs.length, 0);
  const emCasas = grupos.filter((g) => casas.some((c) => c.id === g.chave)).length;
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Lede title="Documentos">
        {!arquivo.erro && n > 0 && `${plural(n, "documento", "documentos")} em ${plural(emCasas, "casa", "casas")}`}
      </Lede>
      {arquivo.erro ? <p className="vazio">{ERRO_DO_ARQUIVO}</p> : <>
        {n === 0 ? <p className="vazio">Ainda não há documentos.</p> : <ArquivoLista grupos={grupos} />}
        {isAdmin && (
          <details className="rounded-[20px] bg-carta px-4">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Guardar documentos</summary>
            <div className="pb-4"><Carregar fracoes={fracoes} /></div>
          </details>
        )}
      </>}
    </div>
  );
}
