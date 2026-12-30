// POR QUANTO SE VENDIA CADA CASA (30/12/2026). Módulo PURO.
//
// O nível de preços vem de vendas efetivas e de avaliações dos bancos; a variação entre casas vem
// dos anúncios. Nunca se aplica um "desconto de negociação": não há nenhum medido para Viseu.
// É sempre o preço da casa VAZIA. O que um inquilino baixa ao preço não está medido: diz-se, não se calcula.

import { comparavelComHabitacao } from "../calc";
import { isRustico } from "../irs";
import { CONCELHO, LOJAS_PEDIDO, TERRENO_GRANDE_M2, TERRENOS_PEDIDO, VARIACAO, VENDAS } from "./mercado-viseu";
import type { Ativo } from "./snapshot";

/** Nunca "alta": o estado de conservação não se conhece em nenhuma. */
export type ConfiancaDaVenda = "media" | "baixa";
export interface Intervalo { baixo: number; alto: number }
export interface VendaDaCasa extends Intervalo {
  meio: number;
  /** O nível de preços sozinho, sem a variação entre casas: é o que se soma num total. */
  nivel: Intervalo;
  confianca: ConfiancaDaVenda;
  /** Porque é baixa; vazio quando é média. */
  porque: string[];
}

/** Fração autónoma de um prédio urbano ("x-U-n-A"). Um artigo inteiro pode ser uma moradia. */
const ehFracao = (matriz: string | null) => /^[^-]+-U-[^-]+-.+$/i.test(matriz?.trim() ?? "");
/** Fora destas áreas o preço por m² deixa de ser o da mediana. */
const AREA_COMUM = { min: 45, max: 160 };

export function vendaDaCasa(a: Pick<Ativo, "property" | "mercado">): VendaDaCasa | null {
  const p = a.property, area = Number(p.area_m2 ?? 0);
  if (p.status === "vendido" || isRustico(p.matriz_article) || !comparavelComHabitacao(p.typology) || !(area > 0)) return null;
  const viseu = !!p.dicofre?.startsWith(CONCELHO), fracao = ehFracao(p.matriz_article);
  const m2 = viseu ? (fracao ? [VENDAS.usadas, VENDAS.apartamentos] : [VENDAS.moradias, VENDAS.usadas]) : null;
  const nivel = m2 ? { baixo: area * m2[0], alto: area * m2[1] }
    : a.mercado.estimatedValue ? { baixo: a.mercado.estimatedValue, alto: a.mercado.estimatedValue } : null;
  if (!nivel) return null;
  const meio = (nivel.baixo + nivel.alto) / 2;
  const porque = [
    !viseu && "fica fora de Viseu e só há a mediana do concelho",
    viseu && !fracao && "é um prédio ou moradia inteira",
    (area < AREA_COMUM.min || area > AREA_COMUM.max) && "tem uma área pouco comum",
  ].filter((t): t is string => !!t);
  return { meio, baixo: meio * VARIACAO.baixo, alto: meio * VARIACAO.alto, nivel, confianca: porque.length ? "baixa" : "media", porque };
}

/** O que se pede por lojas parecidas. É preço PEDIDO: fica fora de qualquer total. */
export function pedidoDaLoja(a: Pick<Ativo, "property">): Intervalo | null {
  const p = a.property, area = Number(p.area_m2 ?? 0);
  if (!p.dicofre?.startsWith(CONCELHO) || !/com[ée]rc|loja/i.test(p.typology ?? "") || !(area > 0)) return null;
  return { baixo: area * LOJAS_PEDIDO.baixo, alto: area * LOJAS_PEDIDO.alto };
}

/** O que se pede por terrenos rústicos do mesmo tamanho. Se o PDM deixar construir, vale mais. */
export function pedidoDoTerreno(a: Pick<Ativo, "property">): Intervalo | null {
  const p = a.property, area = Number(p.terreno_m2 ?? 0);
  if (!isRustico(p.matriz_article) || !p.dicofre?.startsWith(CONCELHO) || !(area > 0)) return null;
  const m2 = area < TERRENO_GRANDE_M2 ? TERRENOS_PEDIDO.pequenos : TERRENOS_PEDIDO.grandes;
  return { baixo: area * m2.baixo, alto: area * m2.alto };
}
