import { redirect } from "next/navigation";
import { ProjecaoChart, type ProjecaoDatum } from "@/components/charts";
import { OwnerSelection, ScopeFilters } from "@/components/gestao/operacional";
import { Bloco, Lede, Linha, Money } from "@/components/kit";
import { EmptyState } from "@/components/ui";
import { horizontePorContrato } from "@/lib/arrears";
import { getSession } from "@/lib/data";
import { fmtEur, monthLabel } from "@/lib/format";
import { AMBITO_LABEL, type Ambito } from "@/lib/gestao";
import { buildSnapshot, getSnapshotComRaw } from "@/lib/portfolio";
import { scopeRaw } from "@/lib/portfolio/ambito";
import { construirConselhos } from "@/lib/portfolio/conselhos";
import { contratosSemPrazo } from "@/lib/portfolio/contagens";
import { capacidadeDeInvestimento, projetar, resumoDaProjecao } from "@/lib/portfolio/futuro";
import { crescimento, serieAnual } from "@/lib/portfolio/renda";
import { Crescimento, Numeros, Sugestoes } from "./projecao-listas";

const MESES_PROJETADOS = 24;
type Query = { ambito?: string; senhorio?: string };
type Carteira = Awaited<ReturnType<typeof getSnapshotComRaw>>;

function calcular(original: Carteira, scope: Ambito, senhorio?: string) {
  const { raw, excluded } = scopeRaw(original.raw, scope, senhorio);
  const today = original.today;
  const snap = scope === "inteiro" ? original.snap : buildSnapshot(raw, today);
  const horizons = horizontePorContrato(original.raw.receiptsRecentes.flatMap((r) =>
    r.landlord_id ? [{ ...r, landlord_id: r.landlord_id, issue_date: r.issue_date ?? null }] : []), today).porContrato;
  // Só um prazo certo confirmado e documentado faz o contrato parar na data prevista.
  const contracts = raw.contracts.map((c) => c.status === "ativo" && c.term_kind === "prazo_certo"
    && c.terms_confirmed_at && c.term_source && c.expected_end_date ? { ...c, end_date: c.expected_end_date } : c);
  const projecao = projetar({ contracts, payments: raw.payments, hoje: today, meses: MESES_PROJETADOS, horizons });
  const resumo = resumoDaProjecao(projecao);
  const capacidade = capacidadeDeInvestimento({ projecao, expenses: raw.expenses, hoje: today });
  const serie = serieAnual(raw.payments, raw.contracts, today.getFullYear());
  // Só a carteira inteira tem sugestões.
  const conselhos = scope !== "inteiro" ? [] : construirConselhos({
    snap, projecao, capacidade, resumo, hoje: today,
  });
  return { excluded, snap, today, projecao, resumo, capacidade, serie, cresc: crescimento(serie), conselhos };
}

export default async function Projecao({ searchParams }: { searchParams: Promise<Query> }) {
  const { isAdmin } = await getSession();
  if (!isAdmin) redirect("/");

  const q = await searchParams ?? {};
  const original = await getSnapshotComRaw();
  const scope: Ambito = ["carteira", "proprietario"].includes(q.ambito ?? "") ? q.ambito as Ambito : "inteiro";
  const { landlords } = original.raw;
  if (scope === "proprietario" && !landlords.some((l) => l.id === q.senhorio)) {
    return <OwnerSelection title="Projeção" q={q} landlords={landlords} action="/financas" hidden={{ tab: "projecao" }} />;
  }
  const d = calcular(original, scope, q.senhorio);

  return (
    <div className="space-y-6">
      <Lede nivel={2} title="Projeção" />
      <ScopeFilters q={q} landlords={landlords} action="/financas" period={false} search={false} hidden={{ tab: "projecao" }} />
      {d.resumo.total > 0 ? <Estimativa d={d} scope={scope} /> : <EmptyState>Sem rendas para projetar.</EmptyState>}
      <Sugestoes conselhos={d.conselhos} />
      <Crescimento serie={d.serie} cresc={d.cresc} anoCorrente={d.today.getFullYear()} />
      <Linha href="/financas?tab=concentracao" titulo="Concentração" sub="de quem depende a renda" />
      <Detalhes excluidos={d.excluded} espelhadas={d.capacidade.despesasEspelhadas} />
    </div>
  );
}

function Estimativa({ d, scope }: { d: ReturnType<typeof calcular>; scope: Ambito }) {
  const { resumo, projecao } = d;
  const semPrazo = contratosSemPrazo(d.snap).total;
  const dados: ProjecaoDatum[] = projecao.map((m) => ({
    label: monthLabel(m.mes, m.mes.slice(5, 7) === "01"),
    contratado: m.contratado, esperado: m.esperado, p10: m.p10, banda: m.p90 - m.p10,
  }));
  return (
    <>
      <Bloco tom="futuro" tamanho="heroi"
        rotulo={`Receita esperada em ${MESES_PROJETADOS} meses${scope === "inteiro" ? "" : `, ${AMBITO_LABEL[scope].toLowerCase()}`}`}
        valor={<Money value={resumo.total} escala="hero" className="text-inherit text-[length:inherit] md:text-[length:inherit]" />}
        legenda={`cerca de ${fmtEur(Math.round(resumo.mediaMensal / 100) * 100 || resumo.mediaMensal)} por mês, antes de despesas e impostos`}>
        <p className="text-sm">Entre {fmtEur(resumo.totalP10)} e {fmtEur(resumo.totalP90)}</p>
      </Bloco>
      <div className="min-w-0">
        <ProjecaoChart data={dados} />
        <p className="mt-1 text-xs text-tinta-2">Linha cheia: esperado. Tracejado: contratado. Faixa azul: margem.</p>
      </div>
      {semPrazo > 0 && <p className="text-sm text-tinta-2">{semPrazo === 1
        ? "1 contrato sem prazo registado conta como se continuasse"
        : `${semPrazo} contratos sem prazo registado contam como se continuassem`}</p>}
      <Numeros resumo={resumo} capacidade={d.capacidade} />
    </>
  );
}

function Detalhes({ excluidos, espelhadas }: { excluidos: number; espelhadas: boolean }) {
  return (
    <details className="text-sm text-tinta-2">
      <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
      <div className="space-y-2">
        <p>A projeção são receitas ilíquidas: cada renda contratada vezes a probabilidade de ser paga, pelo historial.</p>
        <p>Os recibos não são movimentos do banco. A margem soma limites de cada contrato: não é uma probabilidade do total.</p>
        <p>Um prazo certo confirmado acaba na data prevista. Não se inventam renovações nem contratos novos.</p>
        <p>As despesas repetem os últimos 12 meses (obras: média de 3 anos){espelhadas ? ", com partes estimadas de comproprietários" : ""}. O resultado é antes de impostos, financiamento e gastos por registar.</p>
        <p>O crescimento ao ano compara só anos completos.</p>
        {excluidos > 0 && <p>{excluidos === 1 ? "1 imóvel excluído" : `${excluidos} imóveis excluídos`} por quota desconhecida ou fora do âmbito.</p>}
      </div>
    </details>
  );
}
