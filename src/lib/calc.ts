// Cálculos de negócio: rendas esperadas, desvios ao mercado, yields.
import type { Contract, Expense, MarketBenchmark, Payment, Property, RentUpdate, UpdateCoefficient } from "./types";
import { endOfMonthISO } from "./format";
import { classifyUso, isRustico } from "./irs";

/**
 * Um contrato conta para um mês se já tinha começado até ao fim do mês e
 * não tinha terminado antes do início do mês.
 * Nota v1: a renda "esperada" de meses passados usa a renda ATUAL do contrato
 * (não reconstruímos rent_updates mês a mês — os valores reais estão em payments/receipts).
 */
export function contractActiveInMonth(c: Contract, monthKey: string): boolean {
  const mStart = monthKey;
  const mEnd = endOfMonthISO(monthKey);
  if (c.start_date && c.start_date > mEnd) return false;
  if (c.end_date && c.end_date < mStart) return false;
  if (!c.end_date && c.status === "cessado") return false;
  return true;
}

/** Só as colunas que o rent roll usa: deixa passar tanto um `Payment` completo como a
 *  leitura mínima do histórico (ver PaymentLight em portfolio/load.ts). */
export type RollPayment = Pick<Payment, "contract_id" | "ref_month" | "amount">;

export interface MonthRollRow {
  contract: Contract;
  property: Property | undefined;
  expected: number;
  payment: RollPayment | undefined;
}

/** Rent roll de um mês: contratos ativos com o respetivo pagamento (ou falta dele). */
export function monthRoll(
  monthKey: string,
  contracts: Contract[],
  payments: RollPayment[],
  propertiesById: Map<string, Property>,
): MonthRollRow[] {
  const payByContract = new Map(
    payments.filter((p) => p.ref_month.slice(0, 7) === monthKey.slice(0, 7)).map((p) => [p.contract_id, p]),
  );
  return contracts
    .filter((c) => contractActiveInMonth(c, monthKey))
    .map((c) => ({
      contract: c,
      property: propertiesById.get(c.property_id),
      expected: c.rent,
      payment: payByContract.get(c.id),
    }));
}

/** Só para o MERCADO: "T?" é um apartamento de que não se sabe o número de quartos (a
 *  caderneta diz "Habitação"), e a mediana do INE é por m², por isso compara-se na mesma.
 *  `classifyUso` fica como está: é fiscal, e aí "T?" continua por confirmar. */
export function comparavelComHabitacao(typology: string | null): boolean {
  return classifyUso(typology) === "habitacao" || /^t\?$/i.test(typology?.trim() ?? "");
}

/**
 * Benchmark aplicável a uma fração para uma métrica (renda ou venda):
 * primeiro a freguesia (dicofre exato), na falta o concelho (prefixo do dicofre).
 * Rendas e vendas podem vir de períodos diferentes do INE, daí a procura por métrica.
 *
 * As medianas do INE são de ALOJAMENTOS FAMILIARES: comparar a renda de uma loja ou o
 * valor de uma garagem com elas não é uma estimativa fraca, é uma comparação sem
 * significado (uma garagem de 276 m² a 25 €/mês apareceria como o pior yield da
 * carteira). Por isso o uso não habitacional — e o "a confirmar" — não tem benchmark.
 * Fica aqui, e não em cada consumidor, para que o `/mercado`, a ficha e os conselhos
 * `yieldBaixo`/`candidatoAVenda` fiquem todos protegidos pela mesma regra.
 */
export function benchmarkForMetric(
  property: Property,
  benchmarks: MarketBenchmark[],
  metric: "rent" | "sale",
): MarketBenchmark | undefined {
  if (!property.dicofre) return undefined;
  if (!comparavelComHabitacao(property.typology)) return undefined;
  const has = (b: MarketBenchmark) =>
    metric === "rent" ? b.rent_median_m2 !== null && b.rent_median_m2 !== undefined
                      : b.sale_median_m2 !== null && b.sale_median_m2 !== undefined;
  const freg = benchmarks
    .filter((b) => b.level === "freguesia" && b.dicofre === property.dicofre && has(b))
    .sort((a, b) => b.period.localeCompare(a.period));
  if (freg.length > 0) return freg[0];
  const conc = benchmarks
    .filter((b) => b.level === "concelho" && property.dicofre!.startsWith(b.dicofre) && has(b))
    .sort((a, b) => b.period.localeCompare(a.period));
  return conc[0];
}

export interface MarketView {
  rentPerM2: number | null;       // renda atual €/m²
  benchmarkRentM2: number | null; // mediana INE €/m² (novos contratos)
  deviation: number | null;       // ex.: -0.20 = 20% abaixo do mercado
  gapEurMonth: number | null;     // € por mês "na mesa" se abaixo do mercado
  estimatedValue: number | null;  // área × mediana de venda €/m²
  grossYield: number | null;      // renda anual / valor estimado
  benchmark: MarketBenchmark | undefined;
  rentBenchmark?: MarketBenchmark;
  saleBenchmark?: MarketBenchmark;
}

export function marketView(
  property: Property,
  activeContract: Contract | undefined,
  benchmarks: MarketBenchmark[],
): MarketView {
  const rentBench = benchmarkForMetric(property, benchmarks, "rent");
  const saleBench = benchmarkForMetric(property, benchmarks, "sale");
  const area = property.area_m2 && property.area_m2 > 0 ? property.area_m2 : null;
  const rent = activeContract?.rent ?? null;

  const rentPerM2 = rent !== null && area ? rent / area : null;
  const benchmarkRentM2 = rentBench?.rent_median_m2 ?? null;
  const deviation =
    rentPerM2 !== null && benchmarkRentM2 ? rentPerM2 / benchmarkRentM2 - 1 : null;
  const gapEurMonth =
    deviation !== null && deviation < 0 && area && benchmarkRentM2 && rent !== null
      ? benchmarkRentM2 * area - rent
      : null;
  const estimatedValue = area && saleBench?.sale_median_m2 ? area * saleBench.sale_median_m2 : null;
  const grossYield =
    rent !== null && estimatedValue ? (rent * 12) / estimatedValue : null;

  return {
    rentPerM2,
    benchmarkRentM2,
    deviation,
    gapEurMonth,
    estimatedValue,
    grossYield,
    benchmark: rentBench ?? saleBench,
    rentBenchmark: rentBench,
    saleBenchmark: saleBench,
  };
}

/** Soma de despesas de um mês (chave YYYY-MM). */
export function expensesInMonth(expenses: Expense[], monthKey: string): Expense[] {
  const ym = monthKey.slice(0, 7);
  return expenses.filter((e) => e.expense_date.slice(0, 7) === ym);
}

export function sum(values: Array<number | null | undefined>): number {
  let t = 0;
  for (const v of values) t += v ?? 0;
  return t;
}

export interface RentEligibility {
  eligible: boolean;
  /** A carta segue ANTES dos 12 meses, para a renda nova valer logo que os faça. */
  podeEnviarCarta: boolean;
  baseDate: string | null; // último rent_update ou início do contrato — data-base da contagem
  eligibleSince: string | null; // baseDate + 12 meses
  /** O dia 1 em que a nova renda pode valer: depois dos 12 meses, dos 30 dias da carta e do correio. */
  effectiveFrom: string | null;
  /** O coeficiente do ANO em que a subida produz efeito; null se ainda não foi publicado. */
  coefficient: UpdateCoefficient | null;
  /** Todos os coeficientes que entram na renda nova, do mais antigo ao do ano em que vale:
   *  esse e os que ficaram por aplicar e ainda se recuperam. Vazio sem `coefficient`. */
  coeficientes: CoeficienteAplicavel[];
  suggestedRent: number | null; // renda × todos os `coeficientes`
}

export interface CoeficienteAplicavel extends UpdateCoefficient {
  /** Depois deste dia já não se pode aplicar (três anos sobre a primeira data possível). */
  caduca: string;
}

/** Antecedência legal da carta de atualização (art. 1077.º do Código Civil). */
export const ANTECEDENCIA_DA_CARTA_DIAS = 30;
/** Os 30 dias contam da receção: folga para a carta registada chegar às mãos do inquilino. */
const DIAS_DE_CORREIO = 10;
/** A partir de quando a app propõe a carta: 30 dias legais e outros 30 de folga. */
const JANELA_DA_CARTA_DIAS = 60;

function somarDiasISO(dia: string, dias: number): string {
  const d = new Date(`${dia.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** A renda paga-se ao mês: a nova vale sempre a partir de um dia 1. */
function diaUmSeguinte(dia: string): string {
  if (dia.slice(8, 10) === "01") return dia.slice(0, 10);
  return new Date(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)), 1)).toISOString().slice(0, 10);
}

/** O último dia para enviar a carta sem atrasar a subida. */
export function limiteDaCarta(elegivelDesde: string): string {
  return somarDiasISO(diaUmSeguinte(elegivelDesde), -(ANTECEDENCIA_DA_CARTA_DIAS + DIAS_DE_CORREIO));
}

function somarMesesISO(dia: string, meses: number): string {
  const d = new Date(`${dia.slice(0, 10)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + meses);
  return d.toISOString().slice(0, 10);
}

/** Os coeficientes por aplicar podem recuperar-se durante três anos (art. 1077.º, n.º 2, al. d),
 *  do Código Civil). */
const ANOS_PARA_RECUPERAR = 3;

/** O coeficiente do ano em que a subida vale e os que ficaram por aplicar antes dele.
 *  Leitura PRUDENTE da lei, em dois pontos:
 *   · a "primeira data possível" de cada um é 1 de janeiro do seu ano (ou os 12 meses, se vierem
 *     depois), a mais cedo que se pode defender, e os três anos contam daí;
 *   · nunca mais coeficientes do que anos completos em que se sabe que a renda não mexeu
 *     (`paradaDesde`, que só corta e nunca prolonga os três anos), e ficam os recentes. */
export function coeficientesAplicaveis(
  baseDate: string, effectiveFrom: string, coefficients: UpdateCoefficient[], paradaDesde = baseDate,
): CoeficienteAplicavel[] {
  const doze = somarMesesISO(baseDate, 12), ano = Number(effectiveFrom.slice(0, 4));
  if (!coefficients.some((c) => c.year === ano)) return [];
  let anosCompletos = 0;
  while (somarMesesISO(paradaDesde, 12 * (anosCompletos + 1)) <= effectiveFrom) anosCompletos++;
  return coefficients
    .filter((c) => c.year <= ano && `${c.year}-12-31` >= doze)
    .map((c) => {
      const primeiro = `${c.year}-01-01`;
      return { ...c, caduca: somarMesesISO(doze > primeiro ? doze : primeiro, 12 * ANOS_PARA_RECUPERAR) };
    })
    .filter((c) => c.caduca >= effectiveFrom)
    .sort((a, b) => a.year - b.year)
    .slice(-Math.max(1, anosCompletos));
}

/** Art. 25.º do NRAU: arredonda ao cêntimo imediatamente superior, uma só vez, no fim. Em
 *  inteiros, para um resultado exato não subir um cêntimo por erro de vírgula flutuante. */
export function rendaComCoeficientes(renda: number, coeficientes: UpdateCoefficient[]): number {
  const escala = BigInt(10_000);
  let centimos = BigInt(Math.round(renda * 100)), divisor = BigInt(1);
  for (const c of coeficientes) {
    centimos *= BigInt(Math.round(c.coefficient * 10_000));
    divisor *= escala;
  }
  return Number((centimos + divisor - BigInt(1)) / divisor) / 100;
}

/**
 * Elegibilidade para aplicar o coeficiente anual (P1-1): só 12 meses depois da
 * última atualização de renda (ou do início do contrato, na falta de uma).
 */
export function rentUpdateEligibility(
  contract: Contract,
  rentUpdates: RentUpdate[],
  coefficients: UpdateCoefficient[],
  todayISO: string,
  /** Primeiro mês com recibos deste contrato. Sem subida vista, só daí para cá se sabe que a
   *  renda não mexeu: antes disso pode ter subido, e um coeficiente não se aplica duas vezes. */
  recibosDesde?: string,
): RentEligibility {
  const lastUpdate = rentUpdates
    .filter((u) => u.contract_id === contract.id)
    .sort((a, b) => b.effective_date.localeCompare(a.effective_date))[0];
  const baseDate = lastUpdate?.effective_date ?? contract.start_date ?? null;
  if (!baseDate) {
    return { eligible: false, podeEnviarCarta: false, baseDate: null, eligibleSince: null, effectiveFrom: null, coefficient: null, coeficientes: [], suggestedRent: null };
  }

  // Tudo em UTC: `new Date("YYYY-MM-DD")` é meia-noite UTC, e somar com o setter LOCAL
  // recuava um dia ao atravessar a mudança de hora de março (com o servidor em Lisboa).
  const eligibleSince = somarMesesISO(baseDate, 12);

  // A carta enviada em dezembro já vale no ano seguinte, com o coeficiente desse ano.
  const avisoISO = somarDiasISO(todayISO, ANTECEDENCIA_DA_CARTA_DIAS + DIAS_DE_CORREIO);
  const effectiveFrom = diaUmSeguinte(eligibleSince > avisoISO ? eligibleSince : avisoISO);
  const coefficient = coefficients.find((c) => c.year === Number(effectiveFrom.slice(0, 4))) ?? null;
  const paradaDesde = !lastUpdate && recibosDesde && recibosDesde > baseDate ? recibosDesde : baseDate;
  const coeficientes = coeficientesAplicaveis(baseDate, effectiveFrom, coefficients, paradaDesde);
  const suggestedRent = coefficient ? rendaComCoeficientes(contract.rent, coeficientes) : null;

  const podeEnviarCarta = eligibleSince <= somarDiasISO(todayISO, JANELA_DA_CARTA_DIAS);
  return { eligible: todayISO >= eligibleSince, podeEnviarCarta, baseDate, eligibleSince, effectiveFrom, coefficient, coeficientes, suggestedRent };
}

export interface VacancyGap {
  propertyId: string;
  gapStart: string; // dia seguinte ao fim do contrato anterior
  gapEnd: string | null; // início do contrato seguinte, ou null se ainda vago hoje
  days: number;
  lostRent: number; // renda do contrato anterior × meses do vazio (30 dias/mês)
}

/**
 * Vazios entre contratos por fração (P2-9): ordena os contratos de cada fração por início e
 * procura folgas entre o fim de um e o início do seguinte. Um vazio sem contrato seguinte
 * (fração ainda hoje sem contrato ativo) conta como aberto (`gapEnd: null`) até `todayISO`.
 * Precisa de `end_date` no contrato anterior — sem ele não há como saber onde começa o vazio.
 */
export function vacancyGaps(contracts: Contract[], todayISO: string): VacancyGap[] {
  const byProperty = new Map<string, Contract[]>();
  for (const c of contracts) {
    const list = byProperty.get(c.property_id) ?? [];
    list.push(c);
    byProperty.set(c.property_id, list);
  }

  const gaps: VacancyGap[] = [];
  for (const [propertyId, list] of byProperty) {
    const sorted = list.slice().sort((a, b) => (a.start_date ?? "").localeCompare(b.start_date ?? ""));
    for (let i = 0; i < sorted.length; i++) {
      const prev = sorted[i];
      if (!prev.end_date) continue; // ainda ativo ou sem data de fim registada — não é vazio conhecido
      const gapStartDate = new Date(`${prev.end_date.slice(0, 10)}T00:00:00Z`);
      gapStartDate.setUTCDate(gapStartDate.getUTCDate() + 1);
      const gapStart = gapStartDate.toISOString().slice(0, 10);

      const next = sorted[i + 1];
      const gapEnd = next?.start_date ?? null;
      if (gapEnd !== null && gapEnd <= gapStart) continue; // sem folga real (renovação same-day)

      const endForCalc = gapEnd ?? todayISO;
      if (endForCalc <= gapStart) continue; // vazio "aberto" que ainda não teve nenhum dia (fim=hoje)
      const days = Math.round((new Date(endForCalc).getTime() - new Date(gapStart).getTime()) / 86400000);
      const lostRent = Math.round((days / 30) * prev.rent * 100) / 100;

      gaps.push({ propertyId, gapStart, gapEnd, days, lostRent });
    }
  }
  return gaps;
}

/**
 * Contratos ativos cuja data de fim cai dentro de `horizonDays` (P2-8, só o alerta — sem gerar
 * carta nem calcular prazos legais de denúncia/renovação, que dependem do tipo/duração do
 * contrato e não estão modelados aqui). Ordenado por data de fim mais próxima primeiro.
 */
export function upcomingContractEnds(
  contracts: Contract[],
  todayISO: string,
  horizonDays = 90,
): Contract[] {
  const horizon = new Date(`${todayISO.slice(0, 10)}T00:00:00Z`);
  horizon.setUTCDate(horizon.getUTCDate() + horizonDays);
  const horizonISO = horizon.toISOString().slice(0, 10);
  return contracts
    .filter((c) => c.status === "ativo" && c.end_date && c.end_date >= todayISO && c.end_date <= horizonISO)
    .sort((a, b) => a.end_date!.localeCompare(b.end_date!));
}

/**
 * P0-2c: terrenos (não arrendáveis) e imóveis vendidos saem de todas as métricas
 * correntes (ocupação, potencial de mercado, atrasos, saúde dos dados) — o histórico
 * de contratos/recibos fica na BD, só deixa de contar para os números de hoje.
 */
// Aceita `Pick<Property, "status">` (não só `Property` inteiro) para servir também
// leituras parciais do Supabase que só pedem as colunas de que precisam (ex.: atrasos).
/** Rústicos também ficam de fora (2026-10-03): os do Portal chegam com `status = vago` e
 *  entravam como frações por arrendar — a ocupação descia e a Saúde pedia área e tipologia
 *  a um terreno. O teste é o `-R-` do artigo, o mesmo do AIMI (`isRustico`). */
export function isCurrentProperty(
  p: Pick<Property, "status"> & Partial<Pick<Property, "matriz_article">>,
): boolean {
  return p.status !== "terreno" && p.status !== "vendido" && !isRustico(p.matriz_article);
}

export function currentProperties<T extends Pick<Property, "status"> & Partial<Pick<Property, "matriz_article">>>(
  list: T[],
): T[] {
  return list.filter(isCurrentProperty);
}

/** Campos da ficha da fração que estão em falta, por nome PT-PT.
 *
 *  Vive aqui (e não dentro do `computeHealth`) porque tem DOIS consumidores com
 *  propósitos diferentes: a Saúde dos dados, que os lista como anomalia, e a tira de
 *  Cobertura, que os conta para dizer o que a app não sabe. A regra tem de ser a
 *  mesma nos dois — são estes 4 campos que bloqueiam o €/m² vs INE, o valor estimado
 *  e metade dos casos de art. 72.º (ver PLANO.md, Apêndice B.2).
 */
export function missingFichaFields(
  p: Pick<Property, "area_m2" | "typology" | "dicofre" | "vpt">,
): string[] {
  const missing: string[] = [];
  if (!p.area_m2) missing.push("área");
  if (!p.typology) missing.push("tipologia");
  if (!p.dicofre) missing.push("freguesia");
  if (!p.vpt) missing.push("VPT");
  return missing;
}

/** Lista de territórios (freguesias/concelhos) disponível nos benchmarks, para o formulário da fração. */
export type GeoBenchmark = Pick<
  MarketBenchmark,
  "dicofre" | "parish_name" | "municipality" | "level"
>;

export function geoOptionsFromBenchmarks(
  benchmarks: GeoBenchmark[],
): Array<{ code: string; label: string; level: "freguesia" | "concelho" }> {
  const seen = new Map<string, { code: string; label: string; level: "freguesia" | "concelho" }>();
  for (const b of benchmarks) {
    if (seen.has(b.dicofre)) continue;
    const label =
      b.level === "freguesia"
        ? `${b.parish_name ?? b.dicofre}${b.municipality ? ` (${b.municipality})` : ""}`
        : (b.municipality ?? b.parish_name ?? b.dicofre);
    seen.set(b.dicofre, { code: b.dicofre, label, level: b.level });
  }
  return Array.from(seen.values()).sort((a, b) => a.label.localeCompare(b.label, "pt"));
}
