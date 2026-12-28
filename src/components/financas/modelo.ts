import { rentabilidade } from "@/lib/portfolio/rentabilidade";
import { EXPENSE_CATEGORY_LABEL, type ExpenseCategory } from "@/lib/types";

export function separadorFinanceiro(tab?: string): string {
  if (tab === "mercado") return "baratas";
  if (tab === "poupanca") return "impostos";
  return ["baratas", "impostos", "calendario"].includes(tab ?? "") ? tab! : "resultado";
}

type Entrada = Parameters<typeof rentabilidade>[0];

/** Os custos da janela por categoria, com as mesmas regras de `rentabilidade` (obras a um
 *  terço, só as frações contadas). A soma bate com `total`: os cêntimos do arredondamento
 *  vão para a maior parcela. */
export function custosPorCategoria({ ativos, despesas, fim }: Omit<Entrada, "recibos">, total: number) {
  const linhas = (Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[]).map((categoria) => ({
    categoria, nome: EXPENSE_CATEGORY_LABEL[categoria],
    valor: rentabilidade({ ativos, recibos: [], fim,
      despesas: despesas.filter((d) => d.category === categoria) }).totais.custos,
  })).filter((l) => l.valor !== 0).sort((a, b) => b.valor - a.valor);
  if (!linhas.length) return linhas;
  const resto = total - linhas.reduce((s, l) => s + l.valor, 0);
  return [{ ...linhas[0], valor: Math.round((linhas[0].valor + resto) * 100) / 100 }, ...linhas.slice(1)];
}

/** Anos da janela sem nenhum IMI ou condomínio registado (o ano inteiro, porque as despesas
 *  anuais têm data de 31-12). */
export function custosPorRegistar(despesas: Entrada["despesas"], meses: string[]): string[] {
  return [...new Set(meses.map((m) => m.slice(0, 4)))].flatMap((ano) => {
    const falta = (["imi", "condominio"] as const)
      .filter((c) => !despesas.some((d) => d.category === c && d.expense_date.startsWith(ano)))
      .map((c) => (c === "imi" ? "IMI" : "condomínio"));
    return falta.length ? [`Ainda não há ${falta.join(" nem ")} de ${ano} registados.`] : [];
  });
}

export function destinoImpostos(sp: { ano?: string; senhorio?: string }): string {
  const query = new URLSearchParams({ tab: "impostos" });
  if (sp.ano) query.set("ano", sp.ano);
  if (sp.senhorio) query.set("senhorio", sp.senhorio);
  return `/financas?${query}`;
}
