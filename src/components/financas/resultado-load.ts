// O I/O e as contas do Resultado, partilhados com os Indicadores.
import { quotasDeclarantes, scopedExpense } from "@/lib/gestao";
import { addMonthsKey, lastMonthsKeys } from "@/lib/format";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { getReceiptsInPeriod } from "@/lib/portfolio/gestao-load";
import { fontesParadas } from "@/lib/portfolio/insights";
import { rentabilidade } from "@/lib/portfolio/rentabilidade";
import { valorPorInteiro } from "@/lib/portfolio/valor";
import { custosComparaveis, custosPorCategoria, custosPorRegistar } from "./modelo";

/** Com `comAnterior`, devolve também os 12 meses antes, ou null se algum mês não tiver recibos. */
export async function carregarResultado({ comAnterior = false } = {}) {
  const { snap, raw } = await getSnapshotComRaw();
  const fim = snap.fronteiraComum ?? snap.horizon ?? snap.faixaMeses.at(-1)!;
  const meses = lastMonthsKeys(12, fim);
  const recibos = await getReceiptsInPeriod(comAnterior ? lastMonthsKeys(24, fim)[0] : meses[0], fim);
  const declarantes = quotasDeclarantes(raw.expenses, raw.owners);
  const despesas = raw.expenses.flatMap((e) => {
    if (!e.property_id) return [];
    const v = scopedExpense(e, raw.owners, raw.landlords, "inteiro", undefined, declarantes);
    return v.amount === null ? [] : [{ ...e, amount: v.amount }];
  });
  // A janela pára no último mês que todas as fontes conhecem; dizer porquê, em vez de
  // deixar um "até jul" em dezembro sem explicação.
  const paradas = snap.horizon && fim < snap.horizon ? fontesParadas(snap)
    .map((f) => f.nome.startsWith("herança") ? `a ${f.nome}` : f.nome) : [];
  const porque = paradas.length ? `. Acaba aqui porque ${paradas.join(" e ")} não tem recibos importados depois` : "";
  const ativos = snap.correntes.map((a) => ({ property: a.property, contracts: a.contracts,
    valor: valorPorInteiro(a)?.valor ?? null }));
  const r = rentabilidade({ ativos, recibos, despesas, fim });
  const antes = comAnterior ? rentabilidade({ ativos, recibos, despesas, fim: addMonthsKey(fim, -12) }) : null;
  const ids = new Set(ativos.map((a) => a.property.id));
  const completo = antes?.meses.every((m) => recibos.some((x) => !x.cancelled && x.amount > 0
    && ids.has(x.property_id ?? "") && x.ref_month.slice(0, 7) === m.slice(0, 7)));
  const anterior = completo ? antes : null;
  const comparaCustos = !!anterior && custosComparaveis({ ativos, despesas, meses, mesesAntes: anterior.meses,
    inicioObras: lastMonthsKeys(12, addMonthsKey(fim, -36)) });
  return { snap, raw, r, meses, fim, porque, anterior, comparaCustos,
    custos: custosPorCategoria({ ativos, despesas, fim }, r.totais.custos),
    porRegistar: custosPorRegistar(despesas, meses),
    porRegistarAnterior: anterior ? custosPorRegistar(despesas, anterior.meses) : [] };
}
