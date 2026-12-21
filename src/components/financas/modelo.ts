import { addMonthsKey } from "@/lib/format";
import type { PrazoDoAno } from "@/lib/portfolio/agenda";
import { rentabilidade } from "@/lib/portfolio/rentabilidade";
import { EXPENSE_CATEGORY_LABEL, type ExpenseCategory, type InsightState } from "@/lib/types";

export function separadorFinanceiro(tab?: string): string {
  if (tab === "mercado") return "baratas";
  return ["baratas", "concentracao", "impostos", "calendario", "poupanca"].includes(tab ?? "") ? tab! : "resultado";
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

export function prazosFeitos(estados: Pick<InsightState, "kind" | "subject" | "dismissed_at">[]): Set<string> {
  return new Set(estados.filter((e) => e.kind === "prazo" && e.dismissed_at).map((e) => e.subject));
}

/** Os prazos de um mês, com as cartas de renda do mesmo dia juntas numa só entrada. */
export function juntarCartas(prazos: PrazoDoAno[]): PrazoDoAno[][] {
  const grupos = new Map<string, PrazoDoAno[]>();
  for (const p of prazos) {
    const chave = p.tipo === "renda" ? `renda|${p.dia}|${p.feito}` : p.id;
    grupos.set(chave, [...(grupos.get(chave) ?? []), p]);
  }
  return [...grupos.values()];
}

export const tituloDoGrupo = (g: PrazoDoAno[]) =>
  g.length === 1 ? g[0].titulo : `Enviar ${g.length} cartas de atualização de renda`;

export function calendarioVisivel(prazos: PrazoDoAno[], hoje: string) {
  const inicio = `${hoje.slice(0, 7)}-01`;
  const meses = Array.from({ length: 12 }, (_, i) => {
    const mes = addMonthsKey(inicio, i);
    return { mes, prazos: prazos.filter((p) => p.dia >= hoje && p.dia.startsWith(mes.slice(0, 7)))
      .sort((a, b) => a.dia.localeCompare(b.dia) || a.id.localeCompare(b.id)) };
  });
  const limite = new Date(`${hoje}T00:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + 90);
  const porFazer = meses.flatMap((m) => m.prazos).filter((p) => !p.feito);
  // O ganho de uma subida de renda não é dinheiro a pagar: fica fora da soma.
  const conhecidos = porFazer.filter((p) => p.tipo !== "renda" && p.dia <= limite.toISOString().slice(0, 10) && p.valor !== null);
  return {
    meses, proximo: porFazer[0] ?? null,
    tituloDoProximo: porFazer[0] ? tituloDoGrupo(juntarCartas(porFazer)[0]) : undefined,
    valor90Dias: conhecidos.reduce((s, p) => s + Math.round(p.valor! * 100), 0) / 100,
    incluiEstimativas: conhecidos.some((p) => p.estimado),
  };
}
