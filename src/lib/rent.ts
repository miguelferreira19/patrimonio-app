// A renda, inferida dos recibos. Módulo PURO.
//
// Porque existe: havia TRÊS sítios a responder "qual é a renda deste contrato" e os três
// respondiam mal da mesma maneira — pegavam no mês MAIS RECENTE com recibos.
//   - `sync_contract_rents()` (SQL)
//   - `importReceiptsChunk` (wizard) — pior ainda: um recibo, sem somar o mês
//   - a renda de referência dos Atrasos (essa usa mediana, e está bem)
//
// O mês mais recente é o menos fiável de todos: pode ter só parte dos recibos emitidos.
// Em contratos cuja renda vem repartida em vários recibos por mês (16 dos 24 meses no
// 1825765 "Repeses First"; 10 em 18 no 68665 "1PES"), o último mês trazia uma parcela e a
// renda ficou a valer essa parcela: 175 EUR em vez de 331, 179 em vez de 290. Isto é a
// definição única, e o SQL da função foi reescrito para fazer exatamente o mesmo.

import type { RentUpdate, UpdateCoefficient } from "./types";

export interface RendaObservada {
  /** O total mensal que a carteira repete. É a melhor estimativa da renda. */
  valor: number;
  /** Quantos meses da janela mostram esse total. 1 = não se repete, pouco fiável. */
  vezes: number;
}

/** Diferença relativa a partir da qual uma renda registada se considera desalinhada dos
 *  recibos. 5% deixa passar a atualização anual pelo coeficiente (~2%) e apanha os erros
 *  reais, que nos dados desta carteira estavam 38% e 47% abaixo. */
export const DESALINHAMENTO_MIN = 0.05;

/** Meses que o mesmo total tem de aparecer para se confiar nele como renda. */
export const REPETICOES_MIN = 3;

// Estes DOIS valores são também o travão do `sync_contract_rents()` (SQL, fim do
// schema.sql): o botão "Sincronizar rendas" só escreve quando o valor se repete
// REPETICOES_MIN meses E está a mais de DESALINHAMENTO_MIN da renda registada —
// isto é, só mexe no que a Saúde já sinalizava. Dentro dos 5% a renda REGISTADA
// vence a inferida, porque aí a diferença é a atualização anual e os recibos
// ainda estão a mostrar o valor velho. Se mudares um destes números, muda o SQL.

/**
 * A renda inferida dos totais mensais (`mês -> soma dos recibos desse mês`).
 *
 * Escolhe o total que MAIS SE REPETE, desempatando pelo mais recente. Assim:
 *   - um mês parcial aparece uma só vez e perde;
 *   - uma atualização de renda real aparece 2+ vezes e ganha, porque é a mais recente
 *     entre as que se repetem;
 *   - com um único mês de histórico devolve esse mês, com `vezes: 1` a dizer que é frágil.
 *
 * Nota: os totais têm de vir de `receipts.amount` (ILÍQUIDO). Com `payments.amount`
 * (líquido de retenção) todos os inquilinos-empresa pareceriam ter a renda errada.
 */
export function rendaObservada(porMes: Map<string, number>): RendaObservada | null {
  if (porMes.size === 0) return null;

  // Agrupa por valor (a 2 casas), guardando quantas vezes e o mês mais recente.
  const porValor = new Map<number, { vezes: number; ultimo: string }>();
  for (const [mes, total] of porMes) {
    if (!(total >= 1)) continue; // ruído de cêntimos, ou mês sem nada
    const chave = Math.round(total * 100) / 100;
    const atual = porValor.get(chave);
    if (!atual) porValor.set(chave, { vezes: 1, ultimo: mes });
    else {
      atual.vezes += 1;
      if (mes > atual.ultimo) atual.ultimo = mes;
    }
  }
  if (porValor.size === 0) return null;

  let melhor: { valor: number; vezes: number; ultimo: string } | null = null;
  for (const [valor, { vezes, ultimo }] of porValor) {
    const cand = { valor, vezes, ultimo };
    if (!melhor) {
      melhor = cand;
      continue;
    }
    const candRepete = cand.vezes >= 2;
    const melhorRepete = melhor.vezes >= 2;
    // 1) quem se repete vence quem aparece uma vez
    if (candRepete !== melhorRepete) {
      if (candRepete) melhor = cand;
      continue;
    }
    // 2) entre iguais nesse critério, o mais recente
    if (cand.ultimo !== melhor.ultimo) {
      if (cand.ultimo > melhor.ultimo) melhor = cand;
      continue;
    }
    // 3) desempate final pelo valor mais alto (mês com mais recibos emitidos)
    if (cand.valor > melhor.valor) melhor = cand;
  }
  return melhor ? { valor: melhor.valor, vezes: melhor.vezes } : null;
}

/** A renda registada está desalinhada dos recibos, e o suficiente para não ser a
 *  atualização anual? Devolve null quando não há base para afirmar nada. */
export function desalinhamentoDaRenda(
  rent: number,
  observada: RendaObservada | null,
): { direcao: "baixa" | "alta"; diferenca: number; racio: number } | null {
  if (!observada || observada.vezes < REPETICOES_MIN || rent <= 0) return null;
  const racio = rent / observada.valor;
  if (Math.abs(racio - 1) < DESALINHAMENTO_MIN) return null;
  return {
    direcao: racio < 1 ? "baixa" : "alta",
    diferenca: Math.round((observada.valor - rent) * 100) / 100,
    racio: Math.round(racio * 1000) / 1000,
  };
}

// ---------------------------------------------------------------------------
// Quando é que a renda subiu pela última vez (21/12/2026)
// ---------------------------------------------------------------------------
// `rent_updates` está vazia: ninguém regista a subida à mão. Sem ela, a elegibilidade
// contava 12 meses desde o INÍCIO do contrato e dava como "por atualizar" rendas que tinham
// subido em fevereiro. Os recibos contam a história toda, por isso lê-se deles.

/** Meses com o mesmo total para o tratar como um patamar de renda, e não um mês partido. */
const MESES_DE_PATAMAR = 3;
/** Uma subida acabada de fazer ainda não se repetiu; aceita-se se for do tamanho de uma
 *  atualização normal. Um mês com dois recibos (o dobro) fica de fora. */
const SUBIDA_RECENTE_MAX = 0.1;

export interface SubidaDeRenda { mes: string; anterior: number; nova: number }

/** Ao euro, para ignorar cêntimos; numa renda pequena uma subida anual são cêntimos, por isso à décima. */
const patamarDe = (valor: number) => (valor < 100 ? Math.round(valor * 10) / 10 : Math.round(valor));

/** O primeiro mês com recibos de cada contrato: desde quando se conhece a renda. */
export function primeiroMesComRecibos(pagamentos: Array<{ contract_id: string; ref_month: string }>): Record<string, string> {
  const primeiro: Record<string, string> = {};
  for (const p of pagamentos) {
    const mes = `${p.ref_month.slice(0, 7)}-01`;
    if (!primeiro[p.contract_id] || mes < primeiro[p.contract_id]) primeiro[p.contract_id] = mes;
  }
  return primeiro;
}

/** A última SUBIDA na série mensal ("YYYY-MM-01" -> total). Meses parciais, meses com dois
 *  recibos e descidas não contam. `null` quando a renda nunca subiu. */
export function ultimaSubidaDeRenda(porMes: Map<string, number>): SubidaDeRenda | null {
  const serie = Array.from(porMes, ([mes, valor]) => ({ mes, valor, total: patamarDe(valor) }))
    .filter((x) => x.total >= 1).sort((a, b) => a.mes.localeCompare(b.mes));
  const vezes = new Map<number, number>();
  for (const { total } of serie) vezes.set(total, (vezes.get(total) ?? 0) + 1);

  let patamar: { total: number; valor: number } | null = null;
  let ultima: SubidaDeRenda | null = null;
  for (const [i, { mes, total, valor }] of serie.entries()) {
    const repete = (vezes.get(total) ?? 0) >= MESES_DE_PATAMAR;
    const recente = i >= serie.length - (MESES_DE_PATAMAR - 1) && patamar !== null
      && total > patamar.total && total <= patamar.total * (1 + SUBIDA_RECENTE_MAX);
    if (!repete && !recente) continue;
    if (patamar !== null && total > patamar.total) ultima = { mes, anterior: patamar.valor, nova: valor };
    patamar = { total, valor };
  }
  return ultima;
}

const RETENCAO_DE_EMPRESAS = 0.25;
const cent = (v: number) => Math.round(v * 100) / 100;

/** Junta às atualizações registadas as que se leem nos recibos, só quando são mais recentes.
 *  Os pagamentos são líquidos: se a renda nova é 75% da do contrato, houve retenção e os
 *  valores voltam a ilíquidos (é com eles que o extrato e o controlo comparam).
 *  ponytail: se um inquilino deixar de reter IRS parece uma subida. */
export function comSubidasDosRecibos(
  registadas: RentUpdate[],
  pagamentos: Array<{ contract_id: string; ref_month: string; amount: number }>,
  contratos: Array<{ id: string; rent: number }>,
): RentUpdate[] {
  const porContrato = new Map<string, Map<string, number>>();
  for (const p of pagamentos) {
    const meses = porContrato.get(p.contract_id) ?? new Map<string, number>();
    const mes = `${p.ref_month.slice(0, 7)}-01`;
    porContrato.set(p.contract_id, meses.set(mes, (meses.get(mes) ?? 0) + Number(p.amount)));
  }
  const inferidas = contratos.flatMap(({ id, rent }): RentUpdate[] => {
    const s = ultimaSubidaDeRenda(porContrato.get(id) ?? new Map());
    if (!s || registadas.some((u) => u.contract_id === id && u.effective_date >= s.mes)) return [];
    const retida = Math.abs(s.nova - rent * (1 - RETENCAO_DE_EMPRESAS)) <= 1;
    const fator = retida ? 1 - RETENCAO_DE_EMPRESAS : 1;
    return [{ id: `recibos:${id}`, contract_id: id, effective_date: s.mes,
      old_rent: cent(s.anterior / fator), new_rent: cent(s.nova / fator), reason: "coeficiente" }];
  });
  return [...registadas, ...inferidas];
}

/** Coeficientes publicados em Diário da República (Avisos do INE 20980-A/2023, 23099/2024/2,
 *  23174/2025/2 e 24199/2026/2). São lei publicada, por isso ganham à tabela: em 2026 ela
 *  tinha o valor de 2025. A tabela continua a servir para os anos que aqui não estão. */
export const COEFICIENTES_OFICIAIS: readonly UpdateCoefficient[] = [
  { year: 2024, coefficient: 1.0694 },
  { year: 2025, coefficient: 1.0216 },
  { year: 2026, coefficient: 1.0224 },
  { year: 2027, coefficient: 1.0256 },
];

export function coeficientesEmVigor(registados: UpdateCoefficient[]): UpdateCoefficient[] {
  const oficiais = new Set(COEFICIENTES_OFICIAIS.map((c) => c.year));
  return [...COEFICIENTES_OFICIAIS, ...registados.filter((c) => !oficiais.has(c.year))]
    .sort((a, b) => a.year - b.year);
}
