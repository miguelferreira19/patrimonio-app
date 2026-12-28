// QUE RENDAS ESTÃO BARATAS (21/12/2026). Módulo PURO.
//
// Duas coisas diferentes, que nunca se somam:
//   · "podes subir já": o coeficiente anual, em contratos que já fizeram 12 meses;
//   · "diferença para o mercado": a mediana do INE para NOVOS contratos. Só se apanha
//     quando a casa muda de inquilino, e mesmo aí a lei pode limitar a renda nova.

import { addMonthsKey, nomeProprio } from "../format";
import { limiteDaCarta } from "../calc";
import { chaveDaCartaDeRenda, feitosDaCarteira } from "./feito";
import { emAtrasoDaCarteira } from "./insights";
import { chaveDoInquilino, rotaDoInquilino } from "./inquilinos";
import { nomeDaFracao } from "./predios";
import type { Ativo, Snapshot } from "./snapshot";
import { valorPorInteiro } from "./valor";

/** Menos 20% que a mediana já não é ruído de estado, andar ou rua. */
export const DESVIO_BARATA = -0.2;
/** Loja ou garagem que rende por ano menos de 2% do valor das Finanças. */
export const RENDIMENTO_BAIXO = 0.02;

export interface RendaBarata {
  id: string;
  nome: string;
  inquilino: string;
  href: string;
  renda: number;
  /** Renda mediana para a mesma área; null quando não há comparação de mercado. */
  mercado: number | null;
  /** Fração abaixo do mercado (-0.4 = 40% abaixo). */
  desvio: number | null;
  /** Renda anual ÷ valor das Finanças, só onde não há mercado. */
  rendimento: number | null;
}

export interface SubidaPossivel {
  contratoId: string;
  nome: string;
  inquilino: string;
  renda: number;
  nova: number;
  /** Data mais cedo em que pode valer. */
  desde: string;
  /** Data da última subida ou do início do contrato. */
  parada: string;
  /** Primeiro mês sem recibos, se a fonte parou: a renda pode já ter subido sem a app saber. */
  semRecibosDesde: string | null;
  /** Último dia para a carta sair sem atrasar a subida; null = já, quanto antes melhor. */
  enviarAte: string | null;
  /** Este inquilino tem rendas em atraso: avisar antes de lhe subir a renda. */
  emAtraso: boolean;
  /** Chave do estado "feito" (feito.ts): a mesma do Calendário. */
  chaveFeito: string;
}

export interface RendasBaratas {
  /** TODAS as cartas que podem sair (`subir` + `breve`), pelo prazo de envio. É esta a
   *  definição de "rendas que podem subir": usar o tamanho desta lista em todo o lado. */
  cartas: SubidaPossivel[];
  subir: SubidaPossivel[];
  /** As que fazem 12 meses em breve (carta já possível), pela data em que podem valer. */
  breve: SubidaPossivel[];
  /** Σ (nova − renda) de todas as `cartas`, por mês. */
  cartasMes: number;
  baratas: RendaBarata[];
  /** Σ (mercado − renda), por mês, só das baratas com mercado. */
  diferencaMes: number;
  /** Quantas rendas de habitação se puderam comparar. */
  comparadas: number;
}

export function ehBarata(a: Pick<Ativo, "property" | "mercado" | "titulares" | "activeContract">): boolean {
  if (!a.activeContract) return false;
  if (a.mercado.deviation !== null) return a.mercado.deviation <= DESVIO_BARATA;
  const v = valorPorInteiro(a);
  return !!v && v.fonte === "financas" && (a.activeContract.rent * 12) / v.valor < RENDIMENTO_BAIXO;
}

function linhaBarata(a: Ativo): RendaBarata {
  const c = a.activeContract!, area = a.property.area_m2;
  const temMercado = a.mercado.deviation !== null && a.mercado.benchmarkRentM2 !== null && !!area;
  const v = valorPorInteiro(a);
  return {
    id: a.property.id, nome: nomeDaFracao(a.property), inquilino: nomeProprio(c.tenant_name),
    href: rotaDoInquilino(chaveDoInquilino(c)), renda: c.rent,
    mercado: temMercado ? a.mercado.benchmarkRentM2! * area! : null,
    desvio: temMercado ? a.mercado.deviation : null,
    rendimento: !temMercado && v ? (c.rent * 12) / v.valor : null,
  };
}

/** Um contrato já elegível e com subida a sério (a app não manda cartas de cêntimos). */
export function podeSubir(a: Pick<Ativo, "activeContract" | "rendaAtualizavel">): boolean {
  return !!a.activeContract && !!a.rendaAtualizavel?.eligible
    && (a.rendaAtualizavel.suggestedRent ?? 0) > a.activeContract.rent;
}

/** Ainda não fez 12 meses, mas faz em breve: é agora que a carta tem de seguir. */
export function vaiPoderSubir(a: Pick<Ativo, "activeContract" | "rendaAtualizavel">): boolean {
  const r = a.rendaAtualizavel;
  return !!a.activeContract && !!r && !r.eligible && r.podeEnviarCarta && (r.suggestedRent ?? 0) > a.activeContract.rent;
}

/** A carta de atualização pode sair hoje: já elegível, ou a 60 dias de o ser. */
export function podeLevarCarta(a: Pick<Ativo, "activeContract" | "rendaAtualizavel">): boolean {
  return podeSubir(a) || vaiPoderSubir(a);
}

type ComFontes = Pick<Snapshot, "correntes"> & Partial<Pick<Snapshot, "hoje" | "fontes" | "fonteDoContrato" | "arrears">>;

function inicioDaFalha(snap: ComFontes, contratoId: string): string | null {
  const fonte = snap.fontes?.find((f) => f.parada && f.landlord.id === snap.fonteDoContrato?.[contratoId]);
  return fonte ? addMonthsKey(fonte.horizonte, 1) : null;
}

function enviarAte(a: Ativo, hoje: string | undefined): string | null {
  const r = a.rendaAtualizavel!;
  if (r.eligible || !r.eligibleSince) return null;
  const limite = limiteDaCarta(r.eligibleSince);
  return hoje && limite <= hoje ? null : limite;
}

const linhaDeSubida = (snap: ComFontes, devem: ReadonlySet<string>) => (a: Ativo): SubidaPossivel => ({
  contratoId: a.activeContract!.id, nome: nomeDaFracao(a.property),
  inquilino: nomeProprio(a.activeContract!.tenant_name), renda: a.activeContract!.rent,
  nova: a.rendaAtualizavel!.suggestedRent!, desde: a.rendaAtualizavel!.effectiveFrom!,
  parada: a.rendaAtualizavel!.baseDate!,
  // Antes dos 12 meses não pode ter havido outra subida: só há dúvida nas que já os fizeram.
  semRecibosDesde: a.rendaAtualizavel!.eligible ? inicioDaFalha(snap, a.activeContract!.id) : null,
  enviarAte: enviarAte(a, snap.hoje?.slice(0, 10)), emAtraso: devem.has(a.activeContract!.id),
  chaveFeito: chaveDaCartaDeRenda(a.activeContract!.id, a.rendaAtualizavel!.eligibleSince ?? a.rendaAtualizavel!.baseDate!),
});

const ganhoEmCentimos = (s: Pick<SubidaPossivel, "nova" | "renda">) => Math.round((s.nova - s.renda) * 100);

/** Cópia pela ordem do ecrã: maior ganho mensal, depois o prazo (já primeiro) e o nome. */
export function porGanho(cartas: SubidaPossivel[]): SubidaPossivel[] {
  return [...cartas].sort((x, y) => ganhoEmCentimos(y) - ganhoEmCentimos(x)
    || (x.enviarAte ?? "").localeCompare(y.enviarAte ?? "") || x.nome.localeCompare(y.nome, "pt", { numeric: true }));
}

/** As cartas que faltam fazer e as que já foram: um "podes subir" nunca pede a mesma carta duas vezes. */
export function cartasPorFazer(cartas: SubidaPossivel[], estados: Snapshot["insightState"]): {
  porFazer: SubidaPossivel[]; feitas: SubidaPossivel[]; mes: number;
} {
  const feitos = feitosDaCarteira(estados);
  const porFazer = cartas.filter((c) => !feitos.has(c.chaveFeito));
  return { porFazer, feitas: cartas.filter((c) => feitos.has(c.chaveFeito)),
    mes: porFazer.reduce((s, c) => s + ganhoEmCentimos(c), 0) / 100 };
}

export function rendasBaratas(snap: ComFontes): RendasBaratas {
  const devem = new Set(snap.arrears ? emAtrasoDaCarteira({ arrears: snap.arrears }).map((r) => r.contractId) : []);
  const linha = linhaDeSubida(snap, devem);
  const subir = snap.correntes.filter(podeSubir).map(linha)
    .sort((x, y) => (y.nova - y.renda) - (x.nova - x.renda));
  const breve = snap.correntes.filter(vaiPoderSubir).map(linha)
    .sort((x, y) => x.desde.localeCompare(y.desde) || x.nome.localeCompare(y.nome, "pt", { numeric: true }));
  const baratas = snap.correntes.filter(ehBarata).map(linhaBarata)
    .sort((x, y) => ((y.mercado ?? y.renda) - y.renda) - ((x.mercado ?? x.renda) - x.renda));
  const cartas = [...subir, ...breve].sort((x, y) => (x.enviarAte ?? "").localeCompare(y.enviarAte ?? ""));
  return {
    cartas, subir, breve, cartasMes: cartas.reduce((s, x) => s + ganhoEmCentimos(x), 0) / 100,
    baratas, diferencaMes: baratas.reduce((s, b) => s + (b.mercado !== null ? b.mercado - b.renda : 0), 0),
    comparadas: snap.correntes.filter((a) => a.activeContract && a.mercado.deviation !== null).length,
  };
}
