// IMÓVEIS (V4, REDESENHO.md §4.2). Módulo PURO: os prédios com os seus agregados, os
// filtros e a ordem da vista em cartões.
//
// O estado de um mês num prédio é o PIOR estado entre as frações nesse mês: um prédio com
// cinco frações pagas e uma em falta tem um mês em falta. É a leitura certa para quem
// pergunta "está tudo bem nesta casa?"; o detalhe fração a fração está um toque abaixo.

import { comparavelComHabitacao } from "../calc";
import { isRustico } from "../irs";
import { ehBarata, podeLevarCarta } from "./baratas";
import { emAtrasoDaCarteira } from "./insights";
import { agruparPredios } from "./predios";
import type { Ativo, Snapshot } from "./snapshot";
import { somarValores, type ValorDoConjunto } from "./valor";
import type { MonthCellStatus } from "../monthcell";

/** Os meses de um cartão: os fechados que a app conhece, mais o mês em curso. */
export type EstadoMes = MonthCellStatus | "curso";
export type EstadoPredio = "atraso" | "parado" | "vaga" | "sem_contrato" | "terreno" | "vendido" | "em_dia";

export interface ResumoPredio {
  chave: string;
  nome: string;
  morada: string | null;
  tipo: "urbano" | "terrenos" | "sem_artigo";
  fracoes: Array<Ativo & { rotulo: string }>;
  /** Com contrato, mais as que o Portal dá como arrendadas sem contrato na app. */
  arrendadas: number;
  correntes: number;
  renda: number;
  divida: number;
  /** Frações com dívida em atraso. */
  fracoesEmAtraso: number;
  /** As arrendadas sem contrato na app: não se sabe se pagam. */
  ocupadas: number;
  /** Frações mesmo vazias (`estaVaga`). */
  vagas: number;
  meses: EstadoMes[];
  estado: EstadoPredio;
  /** Ids dos senhorios titulares de alguma fração (filtro por senhorio). */
  senhorios: string[];
  atualizaveis: number;
  /** Independente do estado principal: pode haver atraso e fonte parada. */
  recibosParados: boolean;
  /** Quanto vale o conjunto das frações (estimativa). */
  valor: ValorDoConjunto;
  /** Frações com a renda barata (ver baratas.ts). */
  baratas: number;
}

export const MESES_NO_CARTAO = 6;

/** Pior primeiro. `fora` (sem contrato) só ganha se não houver mais nada. */
const ORDEM: MonthCellStatus[] = ["falta", "parcial", "esclarecer", "futuro", "pago", "fora"];

export function piorEstado(estados: MonthCellStatus[]): MonthCellStatus {
  let melhorIdx = ORDEM.length - 1;
  for (const e of estados) melhorIdx = Math.min(melhorIdx, ORDEM.indexOf(e));
  return ORDEM[melhorIdx];
}

/** Uma fração por arrendar: corrente, sem contrato, e que ninguém diz estar ocupada. O Portal
 *  dá algumas como arrendadas sem contrato na app (`ocupadaSemContrato`), e "outro" é uso
 *  próprio. UMA regra, para Início, Imóveis e fichas contarem as mesmas vazias. */
export function estaVaga(a: Pick<Ativo, "corrente" | "activeContract" | "property">): boolean {
  return a.corrente && !a.activeContract && a.property.status !== "arrendado"
    && a.property.status !== "outro" && !isRustico(a.property.matriz_article);
}

export function ocupadaSemContrato(a: Pick<Ativo, "corrente" | "activeContract" | "property">): boolean {
  return a.corrente && !a.activeContract && a.property.status === "arrendado" && !isRustico(a.property.matriz_article);
}

type Entrada = Pick<Snapshot, "ativos" | "fontes" | "fonteDoContrato" | "arrears">;

export function resumirPredios(snap: Entrada): ResumoPredio[] {
  const dividaPorFracao = new Map<string, number>();
  for (const r of emAtrasoDaCarteira(snap)) {
    dividaPorFracao.set(r.propertyId, (dividaPorFracao.get(r.propertyId) ?? 0) + r.debt);
  }
  const parados = new Set(snap.fontes.filter((f) => f.parada).map((f) => f.landlord.id));

  return agruparPredios(snap.ativos).map((p) => {
    const correntes = p.fracoes.filter((f) => f.corrente);
    const comContrato = correntes.filter((f) => f.activeContract);
    const fechados = MESES_NO_CARTAO - 1;
    const largura = Math.max(0, ...correntes.map((f) => f.faixa.length));
    const meses: EstadoMes[] = [];
    for (let i = Math.max(0, largura - fechados); i < largura; i++) {
      meses.push(piorEstado(correntes.map((f) => f.faixa[i]?.status ?? "fora")));
    }
    while (meses.length < fechados) meses.unshift("fora");
    meses.push("curso");

    const divida = p.fracoes.reduce((s, f) => s + (dividaPorFracao.get(f.property.id) ?? 0), 0);
    const fracoesEmAtraso = p.fracoes.filter((f) => (dividaPorFracao.get(f.property.id) ?? 0) > 0).length;
    const parado = comContrato.some((f) => {
      const fonte = snap.fonteDoContrato[f.activeContract!.id];
      return !!fonte && parados.has(fonte);
    });
    const vagas = correntes.filter(estaVaga).length;
    const ocupadas = correntes.filter(ocupadaSemContrato).length;
    const estado: EstadoPredio =
      divida > 0
        ? "atraso"
        : parado
          ? "parado"
          : vagas > 0
            ? "vaga"
            : ocupadas > 0 && comContrato.length === 0
              ? "sem_contrato"
            : correntes.length > 0
              ? "em_dia"
              : p.fracoes.every((f) => f.property.status === "vendido")
                ? "vendido"
                : "terreno";

    return {
      chave: p.chave,
      nome: p.nome,
      morada: p.morada,
      tipo: p.tipo,
      fracoes: p.fracoes,
      arrendadas: comContrato.length + ocupadas,
      ocupadas,
      correntes: correntes.length,
      renda: comContrato.reduce((s, f) => s + f.activeContract!.rent, 0),
      divida,
      fracoesEmAtraso,
      vagas,
      meses,
      estado,
      senhorios: Array.from(new Set(p.fracoes.flatMap((f) => f.titulares.map((t) => t.landlord.id)))),
      atualizaveis: comContrato.filter(podeLevarCarta).length,
      recibosParados: parado,
      valor: somarValores(p.fracoes),
      baratas: comContrato.filter(ehBarata).length,
    };
  });
}

export type FiltroImoveis = "todos" | "atraso" | "parados" | "vagas" | "atualizavel" | "baratas";
export type OrdemImoveis = "valor" | "renda" | "rendimento" | "estado" | "nome";

const PESO: Record<EstadoPredio, number> = { atraso: 0, vaga: 1, sem_contrato: 2, parado: 3, em_dia: 4, terreno: 5, vendido: 6 };

/** Quem precisa de atenção primeiro. Um prédio com a fonte parada e uma casa vaga conta como vaga. */
const peso = (p: ResumoPredio) => p.divida > 0 ? PESO.atraso : p.vagas > 0 ? PESO.vaga : PESO[p.estado];

export function filtrarPredios(
  lista: ResumoPredio[],
  { filtro = "todos", senhorio, ordem = "estado" }: { filtro?: FiltroImoveis; senhorio?: string; ordem?: OrdemImoveis },
): ResumoPredio[] {
  const out = lista.filter((p) => {
    if (senhorio && !p.senhorios.includes(senhorio)) return false;
    if (filtro === "atraso") return p.divida > 0;
    if (filtro === "parados") return p.recibosParados;
    if (filtro === "vagas") return p.vagas > 0;
    if (filtro === "atualizavel") return p.atualizaveis > 0;
    if (filtro === "baratas") return p.baratas > 0;
    return true;
  });
  const porNome = (a: ResumoPredio, b: ResumoPredio) => a.nome.localeCompare(b.nome, "pt", { numeric: true });
  if (ordem === "nome") return out.sort(porNome);
  if (ordem === "renda") return out.sort((a, b) => b.renda - a.renda || porNome(a, b));
  if (ordem === "valor") return out.sort((a, b) => b.valor.valor - a.valor.valor || porNome(a, b));
  if (ordem === "rendimento") {
    return out.sort((a, b) => (b.valor.rendimento ?? -1) - (a.valor.rendimento ?? -1) || porNome(a, b));
  }
  return out.sort((a, b) => peso(a) - peso(b) || b.divida - a.divida || b.valor.valor - a.valor.valor || porNome(a, b));
}

export interface CasaVazia {
  ativo: Ativo;
  /** Primeiro dia sem contrato, quando se conhece o fim do anterior. */
  desde: string | null;
  /** Renda por mês: a do contrato anterior ou a mediana do INE para a área. */
  podiaRender: number | null;
  /** De onde vem `podiaRender`. */
  fonteDaRenda: "contrato" | "mercado" | null;
}

/** Desde quando está vazia uma fração, e quanto podia render. */
export function vagaDaFracao(a: Ativo): CasaVazia {
  const area = a.property.area_m2, mediana = a.mercado.benchmarkRentM2;
  const anterior = a.contracts[0]?.rent || null, mercado = area && mediana ? area * mediana : null;
  return {
    ativo: a,
    desde: a.vazios.filter((v) => v.gapEnd === null).map((v) => v.gapStart).sort().at(-1) ?? null,
    podiaRender: anterior ?? mercado,
    fonteDaRenda: anterior ? "contrato" : mercado ? "mercado" : null,
  };
}

/** As frações vazias, separadas: casas, garagens e arrumos (`anexos`), e o resto (lojas).
 *  `ocupadas` são casas sem contrato na app que o Portal dá como arrendadas: não são vagas. */
export function casasVazias(ativos: Ativo[]): { casas: CasaVazia[]; ocupadas: CasaVazia[]; anexos: number; outras: number } {
  const ehCasa = (a: Ativo) => comparavelComHabitacao(a.property.typology);
  const vagas = ativos.filter(estaVaga);
  const semCasas = vagas.filter((a) => !ehCasa(a));
  const anexos = semCasas.filter((a) => /garag|arrum|arrecad/i.test(a.property.typology ?? "")).length;
  return {
    casas: vagas.filter(ehCasa).map(vagaDaFracao),
    ocupadas: ativos.filter((a) => ocupadaSemContrato(a) && ehCasa(a)).map(vagaDaFracao),
    anexos, outras: semCasas.length - anexos,
  };
}
