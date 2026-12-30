// DECIDIR AS RENDAS (30/12/2026). Módulo PURO: o hoje vem de `snap.hoje`.
//
// Para cada casa arrendada: sobe ou não, até quanto, e quanto se ganha. A carta vem SEMPRE de
// `rendasBaratas` (um número, uma definição). A subida legal e a diferença para o mercado
// nunca se somam: a segunda só existe num contrato novo.

import {
  comparavelComHabitacao, rendaComCoeficientes, type CoeficienteAplicavel,
} from "../calc";
import { nomeProprio } from "../format";
import { RENDA_MODERADA_MAX, RENDA_MODERADA_RATE, taxaAutonoma, usoDoContrato } from "../irs";
import { COEFICIENTES_OFICIAIS } from "../rent";
import type { UpdateCoefficient } from "../types";
import { semAcentos } from "./anuncios";
import { cartasPorFazer, porGanho, rendasBaratas, type SubidaPossivel } from "./baratas";
import { chaveDoInquilino, rotaDoInquilino } from "./inquilinos";
import { nomeDaFracao } from "./predios";
import type { Ativo, Snapshot } from "./snapshot";

export type Veredito = "sobe" | "confirma" | "divida" | "espera";

export interface DecisaoDeRenda {
  contratoId: string; propertyId: string; nome: string; inquilino: string;
  /** /inquilinos/<chave> */ href: string;
  renda: number;
  /** Só com o coeficiente do ano em que vale; null em "espera" sem carta possível. */
  soEsteAno: number | null;
  /** Máximo legal hoje (= suggestedRent). */ nova: number | null;
  ganhoMes: number; // nova - renda, 0 quando não há subida
  coeficientes: CoeficienteAplicavel[];
  desde: string | null; // dia em que a renda nova pode valer
  parada: string | null; // última subida ou início do contrato
  veredito: Veredito;
  carta: SubidaPossivel | null; // null em "espera"
  /** Uma casa vazia um mês custa N meses deste aumento (arredondado para cima). */
  mesesParaPagarUmVazio: number | null;
  /** Taxas de IRS entre as quais cai o ganho de 2027: [mínima, máxima]. */
  taxas: [number, number];
  novoContrato: NovoContrato | null; // só habitação com comparação de mercado
}

export interface NovoContrato {
  mercado: number; // mediana INE × área (estimado)
  /** Teto legal da renda inicial, null quando a casa não teve contrato no período do art. 34.º */
  teto: number | null;
  /** min(mercado, teto): o que se pode pedir. Nunca abaixo da renda de hoje. */
  possivel: number;
  areaGrande: boolean; // > 150 m²: a mediana por m² exagera
  /** Meses que a casa pode estar vazia e ainda compensar no 1.º ano, face a manter com a subida legal. */
  mesesVaziosQueCompensam: number;
}

export interface ResumoDasDecisoes {
  linhas: DecisaoDeRenda[]; // por ganho, "espera" no fim por data
  /** Casas com a carta já feita: fora das contas da subida, mas ainda com mercado por comparar. */
  comCartaFeita: DecisaoDeRenda[];
  porFazer: { n: number; mes: number }; // = cartasPorFazer(rendasBaratas(snap).cartas)
  feitas: number;
  porVeredito: Record<Veredito, { n: number; mes: number }>;
  /** Parcelas do ganho mensal por fazer: soEsteAno + anosPorAplicar = porFazer.mes, ao cêntimo. */
  soEsteAno: number; anosPorAplicar: number;
  liquidoAno: [number, number]; // ganho anual depois de IRS, [pior, melhor]
  /** O que se perde se as cartas não seguirem antes de os coeficientes caducarem. */
  caduca: { data: string; mes: number; rendas: number } | null;
  /** Renda ANUAL (não acumulada) das casas com carta por fazer, em cada um de 5 anos:
   *  `subir` agora e todos os anos, `parado` deixar estar. O ganho é a diferença. */
  cincoAnos: Array<{ ano: number; subir: number; parado: number }>;
}

/** Lei 56/2023, art. 34.º: contratos celebrados neste período limitam a renda do contrato novo. */
const ART_34 = { de: "2018-10-07", ate: "2023-10-06" };
/** Limites gerais da Portaria 176/2019, anexo I, de T0 a T5. Revogada pela Portaria
 *  454/2026/1: os valores estão por confirmar. */
const LIMITES_GERAIS: Record<string, number[]> = {
  viseu: [250, 350, 450, 525, 600, 675], // escalão E2
  satao: [200, 275, 350, 425, 475, 525], // escalão E1
};
const POR_QUARTO_ACIMA_DE_T5 = 50;
const AREA_GRANDE_M2 = 150;
const ANOS_A_PROJETAR = 5;

const cent = (v: number) => Math.round(v * 100);
const somaEmCentimos = <T,>(lista: T[], valor: (x: T) => number) => lista.reduce((s, x) => s + cent(valor(x)), 0);

function limiteGeral(a: Ativo): number | null {
  const tabela = LIMITES_GERAIS[semAcentos(a.property.municipality)];
  const quartos = /^t(\d+)/.exec(semAcentos(a.property.typology))?.[1];
  if (!tabela || quartos === undefined) return null;
  const n = Number(quartos);
  return tabela[n] ?? tabela[5]! + (n - 5) * POR_QUARTO_ACIMA_DE_T5;
}

function tetoDoNovoContrato(a: Ativo, renda: number, coeficientes: CoeficienteAplicavel[]): number | null {
  const noPeriodo = (a.contracts ?? []).some(
    (c) => !!c.start_date && c.start_date >= ART_34.de && c.start_date <= ART_34.ate);
  if (!noPeriodo) return null;
  const pelaUltima = Math.floor((cent(rendaComCoeficientes(renda, coeficientes)) * 102) / 100) / 100;
  return Math.max(pelaUltima, limiteGeral(a) ?? 0);
}

function novoContratoDe(a: Ativo, coeficientes: CoeficienteAplicavel[], nova: number | null): NovoContrato | null {
  const m2 = a.mercado.benchmarkRentM2, area = a.property.area_m2;
  if (!comparavelComHabitacao(a.property.typology) || !m2 || !area || area <= 0) return null;
  const renda = a.activeContract!.rent, mercado = cent(m2 * area) / 100;
  const teto = tetoDoNovoContrato(a, renda, coeficientes);
  const possivel = Math.max(renda, Math.min(mercado, teto ?? Infinity));
  const p = cent(possivel), base = cent(nova ?? renda);
  return {
    mercado, teto, possivel, areaGrande: area > AREA_GRANDE_M2,
    mesesVaziosQueCompensam: Math.max(0, Math.floor((120 * (p - base)) / p) / 10),
  };
}

function taxasDe(a: Ativo, rendaNova: number): [number, number] {
  const c = a.activeContract!, maxima = taxaAutonoma(c, a.property.typology);
  // Não se sabe se os 10% de 2026 sobrevivem em 2027: o ganho fica num intervalo.
  const podeSerModerada = usoDoContrato(c, a.property.typology) === "habitacao" && rendaNova <= RENDA_MODERADA_MAX;
  return [podeSerModerada ? RENDA_MODERADA_RATE : maxima, maxima];
}

function vereditoDe(carta: SubidaPossivel | null): Veredito {
  if (!carta) return "espera";
  if (carta.emAtraso) return "divida";
  return carta.semRecibosDesde ? "confirma" : "sobe";
}

function linha(a: Ativo, carta: SubidaPossivel | null, hoje: string): DecisaoDeRenda {
  const c = a.activeContract!, r = a.rendaAtualizavel;
  const coeficientes = carta ? r?.coeficientes ?? [] : [];
  const nova = carta?.nova ?? null;
  const doAno = coeficientes[coeficientes.length - 1];
  const ganho = nova === null ? 0 : cent(nova) - cent(c.rent);
  const futura = r?.eligibleSince && r.eligibleSince > hoje ? r.effectiveFrom : null;
  return {
    contratoId: c.id, propertyId: a.property.id, nome: nomeDaFracao(a.property),
    inquilino: nomeProprio(c.tenant_name), href: rotaDoInquilino(chaveDoInquilino(c)), renda: c.rent,
    soEsteAno: nova === null ? null : doAno ? rendaComCoeficientes(c.rent, [doAno]) : nova,
    nova, ganhoMes: ganho / 100, coeficientes,
    desde: carta ? carta.desde : futura,
    parada: carta?.parada ?? r?.baseDate ?? c.start_date ?? null,
    veredito: vereditoDe(carta), carta,
    mesesParaPagarUmVazio: ganho > 0 ? Math.ceil(cent(nova!) / ganho) : null,
    taxas: taxasDe(a, nova ?? c.rent),
    // Nas "espera", o teto conta os coeficientes da data futura em que já se pode subir.
    novoContrato: novoContratoDe(a, r?.coeficientes ?? [], nova),
  };
}

/** Ganho anual depois de IRS, em euros: [com as taxas máximas, com as mínimas]. */
function liquidoAnual(linhas: DecisaoDeRenda[]): [number, number] {
  const com = (i: 0 | 1) =>
    Math.round(linhas.reduce((s, l) => s + cent(l.ganhoMes) * 12 * (1 - l.taxas[i]), 0)) / 100;
  return [com(1), com(0)];
}

/** Os coeficientes de anos anteriores ao da subida são os que caducam. */
const porAplicar = (l: DecisaoDeRenda) => l.coeficientes.filter((c) => c.year !== Number(l.desde!.slice(0, 4)));

function primeiraCaducidade(linhas: DecisaoDeRenda[]): ResumoDasDecisoes["caduca"] {
  const data = linhas.flatMap((l) => porAplicar(l).map((c) => c.caduca)).sort()[0];
  if (!data) return null;
  const afetadas = linhas.filter((l) => porAplicar(l).some((c) => c.caduca === data));
  const perdido = afetadas.reduce((s, l) => {
    const perdidos = new Set(porAplicar(l).filter((c) => c.caduca === data));
    const sem = rendaComCoeficientes(l.renda, l.coeficientes.filter((c) => !perdidos.has(c)));
    return s + cent(l.nova!) - cent(sem);
  }, 0);
  return { data, mes: perdido / 100, rendas: afetadas.length };
}

function anoMaisComum(linhas: DecisaoDeRenda[]): number {
  const n = new Map<number, number>();
  for (const l of linhas) {
    const ano = Number(l.desde!.slice(0, 4));
    n.set(ano, (n.get(ano) ?? 0) + 1);
  }
  return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0];
}

function projetar(linhas: DecisaoDeRenda[]): ResumoDasDecisoes["cincoAnos"] {
  if (linhas.length === 0) return [];
  // HIPÓTESE: os anos seguintes repetem o coeficiente mais recente que se conhece.
  const conhecidos: UpdateCoefficient[] = [...COEFICIENTES_OFICIAIS, ...linhas.flatMap((l) => l.coeficientes)];
  const ultimo = conhecidos.reduce((a, b) => (b.year > a.year ? b : a));
  const inicio = anoMaisComum(linhas), parado = (somaEmCentimos(linhas, (l) => l.renda) * 12) / 100;
  // ponytail: a nova renda conta o 1.º ano inteiro, mesmo quando só vale a meio dele.
  let rendas = linhas.map((l) => l.nova!);
  return Array.from({ length: ANOS_A_PROJETAR }, (_, i) => {
    if (i > 0) rendas = rendas.map((r) => rendaComCoeficientes(r, [ultimo]));
    return { ano: inicio + i, subir: (somaEmCentimos(rendas, (r) => r) * 12) / 100, parado };
  });
}

function contarPorVeredito(linhas: DecisaoDeRenda[]): ResumoDasDecisoes["porVeredito"] {
  const de = (v: Veredito) => {
    const dele = linhas.filter((l) => l.veredito === v);
    return { n: dele.length, mes: somaEmCentimos(dele, (l) => l.ganhoMes) / 100 };
  };
  return { sobe: de("sobe"), confirma: de("confirma"), divida: de("divida"), espera: de("espera") };
}

/** Pela ordem do ecrã: as cartas por ganho, depois as "espera" pela data (sem data no fim). */
function linhasPorOrdem(snap: Snapshot, porFazer: SubidaPossivel[], feitas: SubidaPossivel[]) {
  const hoje = snap.hoje.slice(0, 10);
  const jaFeitas = new Set(feitas.map((c) => c.contratoId));
  const ativos = new Map(snap.correntes.filter((a) => a.activeContract).map((a) => [a.activeContract!.id, a]));
  const comEssaCarta = (cartas: SubidaPossivel[]) => porGanho(cartas).map((c) => linha(ativos.get(c.contratoId)!, c, hoje));
  const vistas = new Set(porFazer.map((c) => c.contratoId));
  const aEspera = [...ativos].filter(([id]) => !vistas.has(id) && !jaFeitas.has(id))
    .map(([, a]) => linha(a, null, hoje))
    .sort((x, y) => (x.desde ?? "9999").localeCompare(y.desde ?? "9999")
      || x.nome.localeCompare(y.nome, "pt", { numeric: true }));
  return { linhas: [...comEssaCarta(porFazer), ...aEspera], comCartaFeita: comEssaCarta(feitas) };
}

export function decisoesDeRenda(snap: Snapshot): ResumoDasDecisoes {
  const { porFazer, feitas, mes } = cartasPorFazer(rendasBaratas(snap).cartas, snap.insightState);
  const { linhas, comCartaFeita } = linhasPorOrdem(snap, porFazer, feitas);
  const comCarta = linhas.filter((l) => l.carta);
  const soEsteAno = somaEmCentimos(comCarta, (l) => l.soEsteAno!) - somaEmCentimos(comCarta, (l) => l.renda);
  return {
    linhas, comCartaFeita, porFazer: { n: porFazer.length, mes }, feitas: feitas.length,
    porVeredito: contarPorVeredito(linhas),
    soEsteAno: soEsteAno / 100, anosPorAplicar: (cent(mes) - soEsteAno) / 100,
    liquidoAno: liquidoAnual(comCarta),
    caduca: primeiraCaducidade(comCarta),
    cincoAnos: projetar(comCarta),
  };
}

/** A diferença para o mercado que a lei deixa pedir num contrato NOVO, por mês, para além da
 *  subida legal. Nunca se soma a essa subida. */
export function diferencaPossivel(linhas: DecisaoDeRenda[]): number {
  return linhas.reduce((s, l) => s + (l.novoContrato
    ? Math.max(0, cent(l.novoContrato.possivel) - cent(l.nova ?? l.renda)) : 0), 0) / 100;
}
