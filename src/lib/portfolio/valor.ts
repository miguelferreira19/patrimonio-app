// QUANTO VALE CADA IMÓVEL (21/12/2026). Módulo PURO.
//
// Habitação: área × mediana de venda do INE. O resto (lojas, garagens, arrumos) não tem
// mediana, e mostra-se o valor que as Finanças lhe dão (VPT), com esse nome. Rústicos e
// vendidos ficam sem valor: o VPT de um terreno agrícola são cêntimos e enganava o total.

import { isRustico } from "../irs";
import type { Ativo, Snapshot } from "./snapshot";

export type FonteDoValor = "mercado" | "financas";
export interface ValorEstimado { valor: number; fonte: FonteDoValor }

/** Abaixo de meia quota o imóvel não é da família: conta só a parte dela. Entre 50% e 100%
 *  as quotas costumam estar por registar (saúde dos dados), e conta por inteiro. */
const QUOTA_MINORITARIA = 50;

export function parteDaFamilia(a: Pick<Ativo, "titulares">): number {
  const quota = a.titulares.reduce((s, t) => s + Number(t.quota), 0);
  return quota > 0 && quota < QUOTA_MINORITARIA ? quota / 100 : 1;
}

/** Uma estimativa não tem euros exatos: milhares, ou centenas abaixo de 10 000 €. */
export function arredondarValor(v: number): number {
  const passo = v >= 10_000 ? 1000 : 100;
  return Math.round(v / passo) * passo;
}

/** O imóvel inteiro. É o que se compara com a renda, que também vem por inteiro. */
export function valorPorInteiro(a: Pick<Ativo, "property" | "mercado">): ValorEstimado | null {
  const p = a.property;
  if (p.status === "vendido" || isRustico(p.matriz_article)) return null;
  if (a.mercado.estimatedValue) return { valor: a.mercado.estimatedValue, fonte: "mercado" };
  return p.vpt && p.vpt > 0 ? { valor: Number(p.vpt), fonte: "financas" } : null;
}

/** O que a fração vale para a família. */
export function valorDaFracao(a: Pick<Ativo, "property" | "mercado" | "titulares">): ValorEstimado | null {
  const v = valorPorInteiro(a);
  return v && { ...v, valor: v.valor * parteDaFamilia(a) };
}

export interface ValorDoConjunto {
  valor: number;
  mercado: number;
  financas: number;
  /** Frações com valor, e as que ficaram de fora por faltarem dados. */
  comValor: number;
  semValor: number;
  /** Renda anual contratada ÷ valor de TUDO, com as vazias a pesar. É o que se mostra. */
  rendimento: number | null;
  /** O mesmo só sobre as arrendadas: mostrar sempre com "só das arrendadas" ao lado. */
  rendimentoArrendadas: number | null;
}

export function somarValores(ativos: Array<Pick<Ativo, "property" | "mercado" | "titulares" | "activeContract">>): ValorDoConjunto {
  const contaveis = ativos.filter((a) => a.property.status !== "vendido" && !isRustico(a.property.matriz_article));
  const linhas = contaveis.flatMap((a) => {
    const v = valorDaFracao(a);
    return v ? [{ ...v, renda: (a.activeContract?.rent ?? 0) * 12 * parteDaFamilia(a) }] : [];
  });
  const soma = (f: (l: (typeof linhas)[number]) => number) => linhas.reduce((s, l) => s + f(l), 0);
  const arrendadas = linhas.filter((l) => l.renda > 0);
  const base = arrendadas.reduce((s, l) => s + l.valor, 0);
  const renda = arrendadas.reduce((s, l) => s + l.renda, 0), valor = soma((l) => l.valor);
  return {
    valor,
    mercado: soma((l) => (l.fonte === "mercado" ? l.valor : 0)),
    financas: soma((l) => (l.fonte === "financas" ? l.valor : 0)),
    comValor: linhas.length,
    semValor: contaveis.length - linhas.length,
    rendimento: base > 0 ? renda / valor : null,
    rendimentoArrendadas: base > 0 ? renda / base : null,
  };
}

export function valorDaCarteira(snap: Pick<Snapshot, "ativos">): ValorDoConjunto {
  return somarValores(snap.ativos);
}
