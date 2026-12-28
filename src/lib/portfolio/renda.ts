// Análise fina da renda (V3, Fase F3, ver V3.md).
//
// Porque existe: a V2 olhava para 12 meses de histórico quando a base tem uma dezena de
// anos de série mensal. Este módulo lê os pagamentos todos e devolve a leitura ao ano
// (acumulado, série anual, crescimento). Módulo PURO: sem I/O, sem React, sem
// `new Date()` escondido, o relógio entra sempre por parâmetro `hoje: Date` (mesma
// convenção de `snapshot.ts` e `arrears.ts`).
//
// REGRA: nada de regra de negócio nova aqui além da agregação. O contrato ativo num mês
// vem de `contractActiveInMonth` (calc.ts).

import { contractActiveInMonth, type RollPayment } from "../calc";
import { addMonthsKey, monthKeyFromDate } from "../format";
import type { Contract } from "../types";

// ---------------------------------------------------------------------------
// 1. Acumulado do ano (este ano vs ano anterior, linha a linha)
// ---------------------------------------------------------------------------

export interface PontoAcumulado {
  /** Chave do mês do ANO CORRENTE, no formato "YYYY-MM-01" (a mesma convenção do
   *  resto da app: `monthKeyFromDate`/`addMonthsKey`). Serve para o eixo do gráfico. */
  mes: string;
  /** Acumulado de janeiro até este mês, no ano corrente. `null` num mês que ainda não
   *  começou, para o gráfico não desenhar uma linha a cair para zero. */
  esteAno: number | null;
  /** Acumulado de janeiro até este mês, no ano anterior. Sempre completo. */
  anoAnterior: number;
}

/**
 * 12 pontos (janeiro a dezembro) com o total ACUMULADO de pagamentos do ano corrente e
 * do ano anterior, para o mesmo mês. `esteAno` fica a `null` nos meses ainda por vir do
 * ano corrente; `anoAnterior` está sempre completo porque o ano já acabou.
 */
export function acumuladoDoAno(payments: RollPayment[], hoje: Date): PontoAcumulado[] {
  const anoAtual = hoje.getFullYear();
  const jan1DoAno = `${anoAtual}-01-01`;
  const mesAtualKey = monthKeyFromDate(hoje).slice(0, 7); // "YYYY-MM"

  const porMes = new Map<string, number>();
  for (const p of payments) {
    const chave = p.ref_month.slice(0, 7); // "YYYY-MM", ignora o dia
    porMes.set(chave, (porMes.get(chave) ?? 0) + p.amount);
  }

  const pontos: PontoAcumulado[] = [];
  let acumEste = 0;
  let acumAnterior = 0;
  for (let i = 0; i < 12; i++) {
    const mesChave = addMonthsKey(jan1DoAno, i); // "YYYY-MM-01" do ano corrente
    const chaveEste = mesChave.slice(0, 7);
    const chaveAnterior = `${anoAtual - 1}-${chaveEste.slice(5, 7)}`;

    acumEste += porMes.get(chaveEste) ?? 0;
    acumAnterior += porMes.get(chaveAnterior) ?? 0;

    const decorrido = chaveEste <= mesAtualKey;
    pontos.push({
      mes: mesChave,
      esteAno: decorrido ? acumEste : null,
      anoAnterior: acumAnterior,
    });
  }
  return pontos;
}

/** O ano corrente contra o MESMO período do ano anterior, até `ate` ("YYYY-MM-01").
 *  É a única comparação honesta de um ano a meio. `null` quando `ate` não é um mês já
 *  decorrido do ano corrente (em janeiro, antes de haver dados, não há nada a comparar). */
export function anoContraAnterior(
  acumulado: PontoAcumulado[],
  ate: string | null,
): { ate: string; esteAno: number; anoAnterior: number; variacao: number | null } | null {
  const p = ate ? acumulado.find((x) => x.mes === ate) : undefined;
  if (!p || p.esteAno === null) return null;
  return {
    ate: p.mes,
    esteAno: p.esteAno,
    anoAnterior: p.anoAnterior,
    variacao: p.anoAnterior > 0 ? p.esteAno / p.anoAnterior - 1 : null,
  };
}

// ---------------------------------------------------------------------------
// 2. Série anual e crescimento
// ---------------------------------------------------------------------------

export interface AnoRenda {
  ano: number;
  recebido: number;
  /** Meses do ano em que a carteira teve pelo menos um contrato ativo, com teto na
   *  fronteira de dados (o maior mês visto nos pagamentos). É o denominador honesto de
   *  `rendaMediaMensal`: um mês sem nenhum contrato ativo (antes do primeiro arrendamento,
   *  ou ainda por vir no ano corrente) não deve diluir a média. */
  meses: number;
  rendaMediaMensal: number;
  /** true no ano corrente (o mais recente com dados) e em qualquer ano com menos de 12
   *  meses de dados (o primeiro ano da carteira, tipicamente). */
  parcial: boolean;
}

/**
 * Série anual de recebido, do primeiro ano com pagamentos até ao ano corrente.
 *
 * `anoAtual` é o ano de hoje: rendas já pagas de meses do ano seguinte ficam de fora. Sem
 * este teto, uma só renda adiantada fazia de 2027 o ano corrente e 2026, ainda a meio,
 * aparecia como um ano completo com uma quebra. O último ano da série é sempre parcial. `contracts` entra para bater o `meses` com meses em que a carteira
 * esteve mesmo a operar (via `contractActiveInMonth`), e não com meses em que por acaso
 * caiu um pagamento.
 */
export function serieAnual(todos: RollPayment[], contracts: Contract[], anoAtual: number): AnoRenda[] {
  const payments = todos.filter((p) => Number(p.ref_month.slice(0, 4)) <= anoAtual);
  if (payments.length === 0) return [];

  const recebidoPorAno = new Map<number, number>();
  let horizonMes = ""; // "YYYY-MM", o maior mês visto nos pagamentos
  for (const p of payments) {
    const chave = p.ref_month.slice(0, 7);
    const ano = parseInt(chave.slice(0, 4), 10);
    recebidoPorAno.set(ano, (recebidoPorAno.get(ano) ?? 0) + p.amount);
    if (chave > horizonMes) horizonMes = chave;
  }

  const anos = Array.from(recebidoPorAno.keys()).sort((a, b) => a - b);
  const anoInicio = anos[0];
  const anoCorrente = anos[anos.length - 1];

  const out: AnoRenda[] = [];
  for (let ano = anoInicio; ano <= anoCorrente; ano++) {
    // No ano corrente o mês final é a fronteira de dados; nos anos fechados são os 12
    // meses do calendário, mesmo que o ano tenha começado depois de janeiro.
    const ultimoMes = ano === anoCorrente ? horizonMes : `${ano}-12`;

    let meses = 0;
    for (let m = 1; m <= 12; m++) {
      const chave = `${ano}-${String(m).padStart(2, "0")}`;
      if (chave > ultimoMes) break;
      const monthKeyDoMes = `${chave}-01`;
      if (contracts.some((c) => contractActiveInMonth(c, monthKeyDoMes))) meses += 1;
    }

    const recebido = recebidoPorAno.get(ano) ?? 0;
    out.push({
      ano,
      recebido,
      meses,
      rendaMediaMensal: meses > 0 ? recebido / meses : 0,
      parcial: ano === anoCorrente || meses < 12,
    });
  }
  return out;
}

export interface Crescimento {
  /** Taxa de crescimento anual composta, entre o primeiro e o último ano COMPLETOS.
   *  `null` com menos de dois anos completos: não há CAGR de um ano só. */
  cagr: number | null;
  porAno: Array<{ ano: number; variacao: number | null }>;
}

/**
 * Crescimento a partir de uma `serieAnual`. O CAGR ignora anos parciais de propósito:
 * comparar um ano corrente ainda a meio com um ano fechado inflaciona ou deflaciona a
 * taxa consoante a altura do ano em que se olha para o número.
 */
export function crescimento(serie: AnoRenda[]): Crescimento {
  const porAno = serie.map((a, i) => {
    if (i === 0) return { ano: a.ano, variacao: null };
    const anterior = serie[i - 1];
    // Mesma regra do CAGR, ano a ano (2026-10-03): um ano parcial contra um completo dava
    // "+888%" em 2015 (2014 só tinha 5 meses) e "-35%" no ano corrente a meio. Quem quer o
    // ano corrente compara-o pelo acumulado, contra o MESMO período do ano anterior.
    const variacao =
      !a.parcial && !anterior.parcial && anterior.recebido > 0 ? a.recebido / anterior.recebido - 1 : null;
    return { ano: a.ano, variacao };
  });

  const completos = serie.filter((a) => !a.parcial);
  let cagr: number | null = null;
  if (completos.length >= 2) {
    const primeiro = completos[0];
    const ultimo = completos[completos.length - 1];
    const anosEntre = ultimo.ano - primeiro.ano;
    if (anosEntre > 0 && primeiro.recebido > 0) {
      cagr = (ultimo.recebido / primeiro.recebido) ** (1 / anosEntre) - 1;
    }
  }
  return { cagr, porAno };
}
