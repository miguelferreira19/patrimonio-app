import { expenseShare, quotaPctByProperty, usoDoContrato, yearsBetween, type LandlordFiscalYear } from "../irs";
import type { Expense, PropertyOwner } from "../types";
import type { AnoDoSenhorio, ContratoElegivel } from "./ano";
import { semPrazoRegistado } from "./contagens";
import type { Snapshot } from "./snapshot";

const round2 = (valor: number): number => Math.round(valor * 100) / 100;

export type DespesaEmFalta = {
  propertyId: string;
  categoria: string;
  /** Ano em que falta o lançamento. */
  ano: number;
  valorAnterior: number;
};

export function despesasEmFalta(
  despesas: Expense[], propertyIds: string[], ano: number,
): DespesaEmFalta[] {
  const ids = new Set(propertyIds);
  const anteriores = new Map<string, DespesaEmFalta>();
  const atuais = new Set<string>();
  for (const d of despesas) {
    if (d.origem !== "registada" || !d.property_id || !ids.has(d.property_id) ||
      !["imi", "condominio", "seguro"].includes(d.category)) continue;
    const chave = `${d.property_id}:${d.category}`;
    if (d.expense_date.startsWith(`${ano}-`)) atuais.add(chave);
    if (!d.expense_date.startsWith(`${ano - 1}-`)) continue;
    const linha = anteriores.get(chave) ?? {
      propertyId: d.property_id, categoria: d.category, ano, valorAnterior: 0,
    };
    linha.valorAnterior += d.amount;
    anteriores.set(chave, linha);
  }
  return [...anteriores].filter(([chave]) => !atuais.has(chave))
    .map(([, linha]) => ({ ...linha, valorAnterior: round2(linha.valorAnterior) }))
    .sort((a, b) => b.valorAnterior - a.valorAnterior ||
      a.propertyId.localeCompare(b.propertyId) || a.categoria.localeCompare(b.categoria));
}

/** A família é a soma das declarações. O imposto nunca se calcula sobre a soma: cada um declara o seu. */
export function totalDaFamilia(anos: AnoDoSenhorio[]) {
  const soma = (valor: (a: AnoDoSenhorio) => number) => round2(anos.reduce((s, a) => s + valor(a), 0));
  return {
    rendas: soma((a) => a.fy.grossRent),
    dedutiveis: soma((a) => a.fy.deductibleExpenses),
    liquido: soma((a) => a.fy.netIncome),
    imposto: soma((a) => a.fy.bestTax),
    retencao: soma((a) => a.fy.withholding),
    aDocumentar: soma((a) => a.fy.toConfirmExpenses),
    despesasAnoAnterior: soma((a) => a.despesasAnoAnterior),
    semData: soma((a) => a.rendasSemData),
  };
}

/** Rendas do ano que não entram na declaração de ninguém: sem titular registado, ou a parte
 *  da fração que não é de nenhum senhorio da app. */
export function rendasPorAtribuir(
  recibos: Array<{ property_id: string | null; amount: number }>,
  owners: Array<{ property_id: string; quota: number | null }>,
): { semTitular: number; parteDeOutros: number } {
  const quotas = new Map<string, number>();
  for (const o of owners) quotas.set(o.property_id, (quotas.get(o.property_id) ?? 0) + (o.quota ?? 100));
  let semTitular = 0;
  let parteDeOutros = 0;
  for (const r of recibos) {
    const quota = r.property_id ? quotas.get(r.property_id) : undefined;
    if (quota === undefined) semTitular += r.amount;
    else parteDeOutros += r.amount * Math.max(0, 1 - quota / 100);
  }
  return { semTitular: round2(semTitular), parteDeOutros: round2(parteDeOutros) };
}

/** As despesas ainda não chegaram todas: há menos do que no ano anterior, no ano corrente ou a zero. */
export function despesasPorConhecer(atual: number, anterior: number, ano: number, anoCorrente: number): boolean {
  return atual < anterior && (ano === anoCorrente || atual === 0);
}

/** Englobar só poupa quando é o regime mais barato; abaixo de 1 € os dois são iguais. */
export function poupancaDoEnglobamento(fy: LandlordFiscalYear): number {
  const diferenca = round2(fy.autonomousTax - fy.englobedTax);
  return fy.bestRegime === "englobamento" && diferenca >= 1 ? diferenca : 0;
}

/** Contratos únicos elegíveis ao art. 72.º, com as partes dos vários senhorios somadas. */
export function art72DaFamilia(anos: AnoDoSenhorio[]): ContratoElegivel[] {
  const porContrato = new Map<string, ContratoElegivel>();
  for (const e of anos.flatMap((a) => a.elegiveisArt72)) {
    const antes = porContrato.get(e.contract.id)?.savings ?? 0;
    porContrato.set(e.contract.id, { ...e, savings: round2(antes + e.savings) });
  }
  return [...porContrato.values()].sort((a, b) => b.savings - a.savings);
}

/** Despesas recorrentes do ano anterior ainda sem linha no ano, na parte destes senhorios. */
export function despesasPorLancar(
  despesas: Expense[], owners: PropertyOwner[], senhorioIds: string[], propertyIds: string[], ano: number,
): DespesaEmFalta[] {
  const partes = senhorioIds.flatMap((id) => {
    const quotas = quotaPctByProperty(owners, id);
    return despesas.flatMap((d) => {
      const amount = expenseShare(d, id, quotas.get(d.property_id ?? ""), { apenasRegistadas: true });
      return amount ? [{ ...d, amount }] : [];
    });
  });
  return despesasEmFalta(partes, propertyIds, ano);
}

/** Habitação arrendada sem prazo registado, os que levam mais tempo primeiro. */
export function contratosPorEsclarecer(snap: Pick<Snapshot, "correntes" | "hoje">) {
  return snap.correntes.flatMap(({ property, activeContract: c }) => {
    if (!c || !semPrazoRegistado(c) || usoDoContrato(c, property.typology) !== "habitacao") return [];
    return [{ property, anos: c.start_date ? yearsBetween(c.start_date, snap.hoje) : null }];
  }).sort((a, b) => (b.anos ?? -1) - (a.anos ?? -1));
}
