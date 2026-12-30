// QUANTO VALE CADA IMÓVEL (21/12/2026). Módulo PURO.
//
// Habitação: o meio do intervalo de venda (venda.ts). O resto (lojas, garagens, arrumos) não tem
// preços de venda, e mostra-se o valor que as Finanças lhe dão (VPT), com esse nome e FORA do
// total das casas. Rústicos e vendidos ficam sem valor: o VPT de um terreno agrícola são cêntimos.

import { isRustico } from "../irs";
import type { Ativo, Snapshot } from "./snapshot";
import { pedidoDaLoja, pedidoDoTerreno, vendaDaCasa, type Intervalo, type VendaDaCasa } from "./venda";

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
  const venda = vendaDaCasa(a);
  if (venda) return { valor: venda.meio, fonte: "mercado" };
  return p.vpt && p.vpt > 0 ? { valor: Number(p.vpt), fonte: "financas" } : null;
}

/** O que a fração vale para a família. */
export function valorDaFracao(a: Pick<Ativo, "property" | "mercado" | "titulares">): ValorEstimado | null {
  const v = valorPorInteiro(a);
  return v && { ...v, valor: v.valor * parteDaFamilia(a) };
}

export interface ValorDoConjunto {
  /** Só as casas. Num conjunto sem casas (uma loja, uma garagem), o valor das Finanças. */
  valor: number;
  fonte: FonteDoValor;
  /** O que ficou fora de `valor` por só ter o valor das Finanças. */
  foraDoTotal: number;
  /** Frações que contam em `valor`, e as que não têm valor nenhum. */
  comValor: number;
  semValor: number;
  /** Renda anual contratada ÷ `valor`, das mesmas frações, com as vazias a pesar. É o que se mostra. */
  rendimento: number | null;
  /** O mesmo só sobre as arrendadas: mostrar sempre com "só das arrendadas" ao lado. */
  rendimentoArrendadas: number | null;
}

export function somarValores(ativos: Array<Pick<Ativo, "property" | "mercado" | "titulares" | "activeContract">>): ValorDoConjunto {
  const contaveis = ativos.filter((a) => a.property.status !== "vendido" && !isRustico(a.property.matriz_article));
  const todas = contaveis.flatMap((a) => {
    const v = valorDaFracao(a);
    return v ? [{ ...v, renda: (a.activeContract?.rent ?? 0) * 12 * parteDaFamilia(a) }] : [];
  });
  const fonte = todas.some((l) => l.fonte === "mercado") ? "mercado" : "financas";
  const linhas = todas.filter((l) => l.fonte === fonte), arrendadas = linhas.filter((l) => l.renda > 0);
  const soma = (ls: typeof linhas, k: "valor" | "renda") => ls.reduce((s, l) => s + l[k], 0);
  const valor = soma(linhas, "valor"), base = soma(arrendadas, "valor"), renda = soma(arrendadas, "renda");
  return {
    valor, fonte,
    foraDoTotal: soma(todas, "valor") - valor,
    comValor: linhas.length,
    semValor: contaveis.length - todas.length,
    rendimento: base > 0 ? renda / valor : null,
    rendimentoArrendadas: base > 0 ? renda / base : null,
  };
}

export function valorDaCarteira(snap: Pick<Snapshot, "ativos">): ValorDoConjunto {
  return somarValores(snap.ativos);
}

export interface CasaParaVender {
  ativo: Ativo;
  /** Só a parte da família, como em todos os valores. */
  venda: VendaDaCasa;
  parte: number;
  /** Renda por mês, por inteiro: a de hoje e a mediana do INE para contratos novos. */
  renda: number | null;
  rendaDeMercado: number | null;
}
export interface ComPedido { ativo: Ativo; pedido: Intervalo }
export interface VendaDaCarteira {
  casas: CasaParaVender[];
  /** A soma usa só o nível de preços: numa carteira, as casas acima e abaixo da média compensam-se. */
  total: Intervalo;
  /** Das casas arrendadas com as duas rendas conhecidas. */
  rendas: { hoje: number; mercado: number; n: number };
  /** Fora do total: preço pedido nas lojas e nos terrenos, valor das Finanças no resto. */
  lojas: ComPedido[];
  terrenos: ComPedido[];
  outros: { valor: number; n: number };
  terrenosSemArea: number;
  semDados: number;
}

function casaParaVender(ativo: Ativo): CasaParaVender | null {
  const v = vendaDaCasa(ativo);
  if (!v) return null;
  const parte = parteDaFamilia(ativo), { area_m2: area } = ativo.property, mediana = ativo.mercado.benchmarkRentM2;
  return { ativo, parte, renda: ativo.activeContract?.rent ?? null, rendaDeMercado: area && mediana ? area * mediana : null,
    venda: { ...v, baixo: v.baixo * parte, meio: v.meio * parte, alto: v.alto * parte,
      nivel: { baixo: v.nivel.baixo * parte, alto: v.nivel.alto * parte } } };
}

/** Os ativos com preço pedido, só na parte da família. */
const comPedido = (ativos: Ativo[], pedido: (a: Ativo) => Intervalo | null): ComPedido[] => ativos.flatMap((ativo) => {
  const p = pedido(ativo), parte = parteDaFamilia(ativo);
  return p ? [{ ativo, pedido: { baixo: p.baixo * parte, alto: p.alto * parte } }] : [];
});

export function vendaDaCarteira(snap: Pick<Snapshot, "ativos">): VendaDaCarteira {
  const contaveis = snap.ativos.filter((a) => a.property.status !== "vendido");
  const casas = contaveis.flatMap((a) => casaParaVender(a) ?? []).sort((a, b) => b.venda.meio - a.venda.meio);
  const rusticos = contaveis.filter((a) => isRustico(a.property.matriz_article)), terrenos = comPedido(rusticos, pedidoDoTerreno);
  const resto = contaveis.filter((a) => !isRustico(a.property.matriz_article) && !vendaDaCasa(a));
  const lojas = comPedido(resto, pedidoDaLoja);
  const outros = resto.filter((a) => !pedidoDaLoja(a)).map(valorDaFracao);
  const comRendas = casas.filter((c) => c.renda !== null && c.rendaDeMercado !== null);
  return {
    casas, lojas, terrenos, terrenosSemArea: rusticos.length - terrenos.length,
    total: { baixo: casas.reduce((s, c) => s + c.venda.nivel.baixo, 0), alto: casas.reduce((s, c) => s + c.venda.nivel.alto, 0) },
    rendas: { hoje: comRendas.reduce((s, c) => s + c.renda!, 0), mercado: comRendas.reduce((s, c) => s + c.rendaDeMercado!, 0), n: comRendas.length },
    outros: { valor: outros.reduce((s, v) => s + (v?.valor ?? 0), 0), n: outros.filter(Boolean).length },
    semDados: outros.filter((v) => !v).length,
  };
}
