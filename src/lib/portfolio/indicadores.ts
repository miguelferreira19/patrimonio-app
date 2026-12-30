// OS INDICADORES para decidir (30/12/2026). Módulo PURO.
//
// Os custos por casa são atribuição contabilística (ver rentabilidade.ts): aqui os custos só
// entram pelo TOTAL da carteira, nunca por prédio ou fração.
import { isMonthSettled, referenceRent, toMonthKey, type ArrearsRow } from "../arrears";
import { comparavelComHabitacao, contractActiveInMonth, sum, type RollPayment } from "../calc";
import { isRustico, usoDoContrato } from "../irs";
import { cartasPorFazer, rendasBaratas } from "./baratas";
import { contratosSemPrazo } from "./contagens";
import { casasVazias, ocupadaSemContrato } from "./imoveis";
import { emAtrasoDaCarteira } from "./insights";
import type { Rentabilidade } from "./rentabilidade";
import type { Ativo, Snapshot } from "./snapshot";
import { valorDaCarteira } from "./valor";

export type Certeza = "medido" | "estimado";
export interface Indicador { id: string; nome: string; valor: number | null; anterior: number | null;
  unidade: "eur" | "pct"; certeza: Certeza; melhor: "sobe" | "desce"; frase: string }
export interface Alavanca { id: string; nome: string; valor: number; unidade: "por_ano" | "uma_vez";
  certeza: Certeza; detalhe: string; href: string }

const razao = (parte: number, todo: number) => (todo > 0 ? parte / todo : null);
const centimos = (v: number) => Math.round(v * 100) / 100;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

type Simples = Omit<Indicador, "unidade" | "anterior" | "melhor"> & Partial<Pick<Indicador, "anterior" | "melhor">>;
const indicador = (i: Simples): Indicador => ({ unidade: "pct", anterior: null, melhor: "sobe", ...i,
  frase: i.valor === null ? "Sem informação" : i.frase });

/** `anterior` null quando os custos desse ano não estão todos registados. */
function margemECustos(atual: Rentabilidade, anterior: Rentabilidade | null): Indicador[] {
  const margem = (r: Rentabilidade | null) => (r ? razao(r.totais.resultado, r.totais.renda) : null);
  const custos = (r: Rentabilidade | null) => (r ? razao(r.totais.custos, r.totais.renda) : null);
  const m = margem(atual), ficam = Math.round((m ?? 0) * 100);
  return [
    indicador({ id: "margem", nome: "Margem", valor: m, anterior: margem(anterior), certeza: "medido",
      frase: `De cada 100 € de renda ficam ${ficam} €` }),
    indicador({ id: "custos", nome: "Custos", valor: custos(atual), anterior: custos(anterior), certeza: "medido",
      melhor: "desce", frase: `De cada 100 € de renda, ${100 - ficam} € vão em custos` }),
  ];
}

type ParaCobranca = Pick<Snapshot, "correntes" | "arrears">;

/** Os contratos que contam para a cobrança. Fora os parados e os de ritmo próprio, como na dívida;
 *  e também os trimestrais em dia (dentro da sua `cadence`), que senão falhavam dois meses em cada
 *  três. Sem linha de atrasos e sem data de fim não se sabe se parou, por isso também fica fora. */
function contratosCobraveis(snap: ParaCobranca) {
  const linhas = new Map<string, ArrearsRow>(snap.arrears.rows.map((r) => [r.contractId, r]));
  return snap.correntes.flatMap((a) => a.contracts).filter((c) => {
    const r = linhas.get(c.id);
    return r ? !r.stale && r.severity !== "ritmo_proprio"
      && !(r.cadence !== null && r.streak <= r.cadence) : !!c.end_date;
  });
}

/** Meses com renda paga sobre meses com contrato ativo. `esperado` é a renda de referência. */
function cobranca(snap: ParaCobranca, pagamentos: RollPayment[], meses: string[],
  esperado: (contratoId: string, somas: Map<string, number>, renda: number) => number) {
  const porContrato = new Map<string, Map<string, number>>();
  for (const p of pagamentos) {
    const somas = porContrato.get(p.contract_id) ?? new Map<string, number>();
    somas.set(toMonthKey(p.ref_month), (somas.get(toMonthKey(p.ref_month)) ?? 0) + p.amount);
    porContrato.set(p.contract_id, somas);
  }
  let pagos = 0, devidos = 0;
  for (const c of contratosCobraveis(snap)) {
    const somas = porContrato.get(c.id) ?? new Map<string, number>();
    const renda = esperado(c.id, somas, c.rent);
    for (const m of meses.filter((mes) => contractActiveInMonth(c, mes))) {
      devidos += 1;
      if (isMonthSettled(somas.get(m) ?? 0, renda)) pagos += 1;
    }
  }
  return { pagos, devidos, valor: razao(pagos, devidos) };
}

/** Meses com contrato sobre meses possíveis das frações que se podem arrendar. Ficam fora os
 *  terrenos, os vendidos, o uso próprio ("outro") e as arrendadas sem contrato na app. */
function ocupacao(r: Rentabilidade, correntes: Ativo[]) {
  const porId = new Map(correntes.map((a) => [a.property.id, a]));
  const semContrato = correntes.filter(ocupadaSemContrato).length;
  const contam = r.fracoes.filter((l) => {
    const a = porId.get(l.property.id);
    return l.property.status !== "outro" && l.property.status !== "vendido"
      && !isRustico(l.property.matriz_article) && !(a && ocupadaSemContrato(a));
  });
  const possiveis = contam.length * r.meses.length;
  const cheios = possiveis - sum(contam.map((l) => l.mesesVagos));
  return { cheios, possiveis, semContrato, valor: razao(cheios, possiveis) };
}

/** Rendimento líquido: (renda das frações com valor − todos os custos) ÷ o valor delas. Numerador
 *  e denominador por inteiro; os custos só entram pelo total. NÃO se compara por subtração com o
 *  bruto, que é renda contratada hoje, com a parte da família (valor.ts). */
function rendimentoLiquido(r: Rentabilidade): number | null {
  const renda = sum(r.fracoes.filter((l) => (l.valor ?? 0) > 0).map((l) => l.renda));
  return razao(renda - r.totais.custos, r.totais.valor);
}

function mercado(correntes: Ativo[]): number | null {
  const casas = correntes.flatMap((a) => {
    const area = a.property.area_m2, mediana = a.mercado.benchmarkRentM2;
    return a.activeContract && a.mercado.deviation !== null && area && mediana
      ? [{ renda: a.activeContract.rent, mercado: area * mediana }] : [];
  });
  return razao(sum(casas.map((c) => c.renda)), sum(casas.map((c) => c.mercado)));
}

type ParaIndicadores = Pick<Snapshot, "correntes" | "ativos" | "arrears" | "expectedByContract">;

/** `atual` e `anterior` são a `rentabilidade` dos dois períodos de 12 meses; `anterior` é null
 *  quando o período não está completo. `pagamentos`: o histórico (raw.payments). */
export function indicadores({ atual, anterior, comparaCustos = true, snap, pagamentos }: {
  atual: Rentabilidade; anterior: Rentabilidade | null; comparaCustos?: boolean; snap: ParaIndicadores; pagamentos: RollPayment[];
}): Indicador[] {
  const agora = cobranca(snap, pagamentos, atual.meses, (id, _, renda) => snap.expectedByContract[id] ?? renda);
  // A referência da época: a mediana do que se pagava até ao fim desse período.
  const antes = anterior && cobranca(snap, pagamentos, anterior.meses,
    (_, somas, renda) => referenceRent(somas, renda, anterior.meses.at(-1)!));
  const o = ocupacao(atual, snap.correntes);
  const fora = o.semContrato
    ? `. ${o.semContrato === 1 ? "Fica" : "Ficam"} fora ${plural(o.semContrato, "arrendada", "arrendadas")} sem contrato na app` : "";
  const m = mercado(snap.correntes);
  return [
    ...margemECustos(atual, comparaCustos ? anterior : null),
    indicador({ id: "cobranca", nome: "Cobrança", valor: agora.valor, anterior: antes?.valor ?? null,
      certeza: "medido", frase: `${agora.pagos} de ${agora.devidos} meses de renda pagos` }),
    indicador({ id: "ocupacao", nome: "Ocupação", valor: o.valor,
      anterior: anterior ? ocupacao(anterior, snap.correntes).valor : null, certeza: "medido",
      frase: `${o.cheios} de ${o.possiveis} meses com contrato, com lojas e garagens${fora}` }),
    indicador({ id: "bruto", nome: "Rendimento bruto", valor: valorDaCarteira(snap).rendimento,
      certeza: "estimado", frase: "A renda contratada de um ano sobre o valor das casas" }),
    indicador({ id: "liquido", nome: "Rendimento líquido", valor: rendimentoLiquido(atual),
      certeza: "estimado", frase: "O que fica num ano sobre o valor de tudo, com lojas e garagens, antes de IRS" }),
    indicador({ id: "mercado", nome: "Face ao mercado", valor: m, certeza: "estimado",
      frase: `As rendas estão a ${Math.round((m ?? 0) * 100)}% do mercado` }),
  ];
}

type ParaAlavancas = Pick<Snapshot, "correntes" | "arrears" | "insightState">
  & Parameters<typeof rendasBaratas>[0];

/** Onde se ganha mais, do maior para o menor. São coisas diferentes: NUNCA se somam. */
export function alavancas(snap: ParaAlavancas): Alavanca[] {
  const cartas = cartasPorFazer(rendasBaratas(snap).cartas, snap.insightState);
  const confirmar = cartas.porFazer.filter((c) => c.semRecibosDesde).length;
  const vagas = casasVazias(snap.correntes).casas.filter((c) => (c.podiaRender ?? 0) > 0);
  const dividas = emAtrasoDaCarteira(snap);
  const todas: Alavanca[] = [
    { id: "subir", nome: "Subir as rendas", valor: centimos(cartas.mes * 12), unidade: "por_ano", certeza: "estimado",
      detalhe: `${plural(cartas.porFazer.length, "carta", "cartas")} por enviar${confirmar ? `, ${confirmar} por confirmar` : ""}`, href: "/financas?tab=baratas" },
    { id: "vazias", nome: "Arrendar as casas vazias", valor: centimos(sum(vagas.map((c) => c.podiaRender)) * 12),
      unidade: "por_ano", certeza: "estimado", detalhe: plural(vagas.length, "casa vazia", "casas vazias"),
      href: "/imoveis?f=vagas" },
    { id: "divida", nome: "Cobrar o que está em atraso", valor: centimos(sum(dividas.map((r) => r.debt))),
      unidade: "uma_vez", certeza: "medido", detalhe: plural(dividas.length, "contrato", "contratos"), href: "/rendas" },
  ];
  return todas.filter((a) => a.valor > 0).sort((a, b) => b.valor - a.valor);
}

/** O que a app não sabe e limita as contas. `outras`: frases de quem chama (custos por registar). */
export function emFalta(snap: Pick<Snapshot, "correntes" | "hoje">, outras: string[] = []): string[] {
  const prazo = contratosSemPrazo(snap).total;
  const semDados = snap.correntes.filter((a) => {
    const c = a.activeContract, { typology, area_m2 } = a.property;
    return !!c && usoDoContrato(c, typology) === "habitacao" && (!area_m2 || !comparavelComHabitacao(typology));
  }).length;
  return [
    ...(prazo ? [`${plural(prazo, "renda", "rendas")} sem prazo de contrato.`] : []),
    ...(semDados ? [`${plural(semDados, "casa arrendada", "casas arrendadas")} sem área ou tipologia: não se ${semDados === 1 ? "compara" : "comparam"} com o mercado.`] : []),
    ...outras,
    "A app não conhece empréstimos nem seguros de renda.",
  ];
}
