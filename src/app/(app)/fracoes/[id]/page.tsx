import Link from "next/link";
import { redirect } from "next/navigation";
import { CabecalhoFracao } from "@/components/fracao/cabecalho";
import { carregarFracao } from "@/components/fracao/dados";
import { ResumoFracao } from "@/components/fracao/resumo";
import { PagamentosFracao } from "@/components/fracao/pagamentos";
import { ContratoFracao } from "@/components/fracao/contrato";
import { DocumentosFracao } from "@/components/fracao/documentos";
import { DespesasFracao } from "@/components/fracao/despesas";
import { NavegacaoFracao, TABS } from "@/components/fracao/navegacao";
import { getSnapshot } from "@/lib/portfolio";
import { chaveDoInquilino } from "@/lib/portfolio/inquilinos";
import { chaveDoPredio } from "@/lib/portfolio/predios";

export const dynamic = "force-dynamic";

export default async function FracaoPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, query, snap] = await Promise.all([params, searchParams, getSnapshot()]);
  // Com contrato ativo, a ficha da fração é a do inquilino; aqui só fica a fração vaga.
  const contrato = snap.ativos.find((a) => a.property.id === id)?.activeContract;
  if (contrato) redirect(`/inquilinos/${encodeURIComponent(chaveDoInquilino(contrato))}`);
  const tab = TABS.some(([k]) => k === query.tab) ? query.tab! : "resumo";
  const dados = await carregarFracao(id);
  const { chave } = chaveDoPredio(dados.property.matriz_article, id);
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <nav aria-label="Localização">
      <Link href={`/imoveis/${encodeURIComponent(chave)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-tinta-2">‹ Prédio</Link>
    </nav>
    <CabecalhoFracao dados={dados} />
    <NavegacaoFracao dados={dados} tab={tab} />
    {tab === "resumo" && <ResumoFracao dados={dados} />}
    {tab === "pagamentos" && <PagamentosFracao dados={dados} />}
    {tab === "contrato" && <ContratoFracao dados={dados} />}
    {tab === "documentos" && <DocumentosFracao dados={dados} />}
    {tab === "despesas" && <DespesasFracao dados={dados} />}
  </div>;
}
