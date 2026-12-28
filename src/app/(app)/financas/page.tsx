import Link from "next/link";
import { Lede, Linha, Pilulas, Seccao } from "@/components/kit";
import { getSession } from "@/lib/data";
import { todayISO } from "@/lib/format";
import Ano from "@/components/impostos/ano";
import Resultado from "@/components/financas/resultado";
import Calendario from "@/components/calendario/calendario";
import Poupanca from "@/components/financas/poupanca";
import { separadorFinanceiro } from "@/components/financas/modelo";
import Baratas from "@/components/financas/baratas";
import Concentracao from "@/components/financas/concentracao";
import Despesas from "@/components/rentabilidade/despesas";
import Projecao from "@/components/rentabilidade/projecao";

export const dynamic = "force-dynamic";
type Query = { tab?: string; ano?: string; senhorio?: string; ordem?: string; ambito?: string };

export default async function Financas({ searchParams }: { searchParams: Promise<Query> }) {
  const [sp, { isAdmin }] = await Promise.all([searchParams, getSession()]);
  const tab = separadorFinanceiro(sp.tab);
  const hoje = todayISO();
  const ano = sp.ano && /^\d{4}$/.test(sp.ano) ? sp.ano :
    String(Number(hoje.slice(0, 4)) - (Number(hoje.slice(5, 7)) < 7 ? 1 : 0));
  // Despesas e Projeção abrem sozinhas (?tab=despesas), com o separador Resultado aceso.
  const analises = isAdmin ? [["despesas", "Despesas", "o que se gastou, por categoria"],
    ["projecao", "Projeção", "receitas dos próximos 24 meses"]] : [];
  const analise = analises.find(([id]) => id === sp.tab)?.[0];
  const itens = [["resultado", "Resultado"], ["baratas", "Rendas baratas"], ["concentracao", "Concentração"],
    ["impostos", "Impostos"], ["calendario", "Calendário"], ["poupanca", "Poupança"]];
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <Lede title="Finanças" />
    <Pilulas ativo={tab} itens={itens.map(([id, rotulo]) => ({ id, rotulo, href: `/financas?tab=${id}` }))} />
    {tab === "resultado" && analise && <>
      <Link href="/financas" className="inline-flex min-h-11 items-center text-sm font-medium text-acao">Voltar ao Resultado</Link>
      {analise === "despesas" && <Despesas searchParams={Promise.resolve(sp)} />}
      {analise === "projecao" && <Projecao searchParams={Promise.resolve(sp)} />}
    </>}
    {tab === "resultado" && !analise && <>
      <Resultado ordem={sp.ordem} />
      {analises.length > 0 && <Seccao titulo="Mais análises">
        <ul className="divide-y divide-regua">{analises.map(([id, rotulo, sub]) => <li key={id}>
          <Linha href={`/financas?tab=${id}`} titulo={rotulo} sub={sub} /></li>)}</ul>
      </Seccao>}
    </>}
    {tab === "baratas" && <Baratas isAdmin={isAdmin} />}
    {tab === "concentracao" && <Concentracao />}
    {tab === "impostos" && <Ano params={Promise.resolve({ ano })} searchParams={Promise.resolve({ senhorio: sp.senhorio })} />}
    {tab === "calendario" && <Calendario isAdmin={isAdmin} />}
    {tab === "poupanca" && <Poupanca />}
  </div>;
}