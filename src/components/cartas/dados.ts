import { rentUpdateEligibility, type RentEligibility } from "@/lib/calc";
import { getSession } from "@/lib/data";
import { fmtDate, nomeProprio } from "@/lib/format";
import { MINUTAS, minutaAcordo, minutaAtualizacaoRenda, type Minuta, type MinutaDados } from "@/lib/minutas";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { rendasBaratas, type SubidaPossivel } from "@/lib/portfolio/baratas";
import { dividaDaCarta, planoDoAcordo } from "@/lib/portfolio/cartas";
import { chaveDaCartaDeRenda, type Feitos } from "@/lib/portfolio/feito";
import { devedores } from "@/lib/portfolio/inquilinos";
import { moradaPostal, remetenteDosSenhorios } from "@/lib/minutas-folha";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import type { Property } from "@/lib/types";
import { linhas } from "@/lib/supabase/dados";

export const TIPOS_DE_CARTA = ["lembrete", "interpelacao", "resolucao", "acordo", "oposicao", "revogacao", "cessao"] as const;
export type TipoDeCarta = typeof TIPOS_DE_CARTA[number];
export type QueryCarta = { prestacoes?: string; primeira?: string };

export function tipoDeCarta(tipo: string): tipo is TipoDeCarta {
  return TIPOS_DE_CARTA.some((t) => t === tipo);
}

type LocadorDoPortal = { nif: number | string; nome: string };

/** Nomes completos dos locadores, por NIF, de todos os contratos do Portal: a base só guarda
 *  o nome curto do senhorio, que não serve numa carta registada. Só admin lê (RLS); sem
 *  acesso ou sem o NIF no Portal, fica o nome da base. */
async function nomesDoPortal(): Promise<Map<string, string>> {
  const { supabase } = await getSession();
  const q = await supabase.from("pf_contract_details").select("raw->locadores");
  const rows = linhas<{ locadores: LocadorDoPortal[] | null }>(q, "pf_contract_details")
    .map((r) => ({ raw: { locadores: r.locadores ?? [] } }));
  return new Map(rows.flatMap((r) => r.raw.locadores ?? []).map((l) => [String(l.nif), l.nome]));
}

/** Tudo o que as cartas leem, UMA vez: quem gera várias chama isto uma só vez. */
export async function contextoDasCartas() {
  const { snap, raw } = await getSnapshotComRaw();
  return { snap, raw, completos: await nomesDoPortal() };
}
export type ContextoDasCartas = Awaited<ReturnType<typeof contextoDasCartas>>;

export function dadosDaCarta({ snap, raw, completos }: ContextoDasCartas, contractId: string) {
  const contract = raw.contracts.find((c) => c.id === contractId);
  const property = raw.properties.find((p) => p.id === contract?.property_id);
  if (!contract || !property) return null;
  const titulares = raw.owners.filter((o) => o.property_id === property.id).sort((a, b) => b.quota - a.quota)
    .flatMap((o) => raw.landlords.filter((l) => l.id === o.landlord_id));
  const senhorios = titulares.map((l) => ({ nome: nomeProprio((l.nif && completos.get(l.nif)) || l.name), nif: l.nif }));
  const atraso = devedores(snap).flatMap((d) => d.contratos).find((c) => c.contract.id === contractId);
  const dados: MinutaDados | null = senhorios.length ? {
    senhorio: senhorios.map((x) => x.nome).join(" e "),
    senhorioNif: senhorios.length === 1 ? senhorios[0].nif : null, senhorios,
    ...remetenteDosSenhorios(titulares),
    inquilino: nomeProprio(contract.tenant_name), inquilinoNif: contract.tenant_nif,
    morada: moradaPostal(property) || nomeDaFracao(property),
    fracaoRef: nomeDaFracao(property), contratoNo: contract.pf_contract_no,
    inicio: contract.start_date, renda: contract.rent, hoje: snap.hoje,
    fimContrato: contract.expected_end_date ?? contract.end_date,
    antecedenciaDias: contract.notice_days_landlord, divida: dividaDaCarta(atraso),
  } : null;
  return { contract, property, dados, atraso };
}

export type CartaDeSubida =
  | { minuta: Minuta; dados: MinutaDados; property: Property; chaveFeito: string; semRecibosDesde: string | null; motivo?: undefined }
  | { motivo: string };

function porqueNaoSobe(e: RentEligibility, renda: number): string | null {
  if (!e.eligibleSince) return "Não foi possível calcular a elegibilidade deste contrato: falta a data de início ou uma atualização de renda anterior.";
  if (!e.podeEnviarCarta) return `Ainda é cedo: a renda só pode subir a partir de ${fmtDate(e.eligibleSince)}. A carta faz-se nos 60 dias antes.`;
  if (!e.coefficient || e.suggestedRent === null) return "Ainda não foi publicado o coeficiente do ano em que a subida produz efeito.";
  return e.suggestedRent > renda ? null : "Com os coeficientes em vigor a renda não sobe.";
}

export function cartaDeSubida(ctx: ContextoDasCartas, contractId: string): CartaDeSubida {
  const base = dadosDaCarta(ctx, contractId);
  if (!base) return { motivo: "Este contrato não existe ou foi removido." };
  const { contract, property, dados } = base;
  if (contract.status !== "ativo") return { motivo: "Este contrato já está cessado. Só os contratos ativos têm carta de atualização de renda." };
  if (!dados) return { motivo: "Esta fração não tem senhorio associado. Associa um proprietário na ficha da fração antes de gerar a carta." };
  // O raw já traz as subidas lidas dos recibos e os coeficientes em vigor: a conta da carteira.
  const e = rentUpdateEligibility(contract, ctx.raw.rentUpdates, ctx.raw.coefficients, ctx.snap.hoje,
    ctx.raw.recibosDesde?.[contract.id]);
  const motivo = porqueNaoSobe(e, contract.rent);
  if (motivo) return { motivo };
  const minuta = minutaAtualizacaoRenda(dados, {
    coeficientes: e.coeficientes.map((c) => ({ ano: c.year, coeficiente: c.coefficient })),
    novaRenda: e.suggestedRent!, desde: e.effectiveFrom!,
  });
  const naLista = rendasBaratas(ctx.snap).cartas.find((c) => c.contratoId === contractId);
  return { minuta, dados, property, chaveFeito: chaveDaCartaDeRenda(contract.id, e.eligibleSince ?? e.baseDate!),
    semRecibosDesde: naLista?.semRecibosDesde ?? null };
}

/** As cartas de subida que podem sair todas de uma vez (n.º 35). As outras abrem-se uma a uma
 *  e cada uma conta só pelo primeiro motivo; as já geradas não contam. */
export function conjuntoDeSubidas(cartas: SubidaPossivel[], feitos: Feitos, semSenhorio: (contratoId: string) => boolean) {
  const porGerar = cartas.filter((c) => !feitos.has(c.chaveFeito));
  const motivos = porGerar.map((c) => c.emAtraso ? "com rendas em atraso" : c.semRecibosDesde ? "por confirmar"
    : semSenhorio(c.contratoId) ? "sem senhorio" : null);
  const incluidas = porGerar.filter((_, i) => motivos[i] === null);
  const deFora = ["com rendas em atraso", "por confirmar", "sem senhorio"]
    .map((m) => ({ m, n: motivos.filter((x) => x === m).length })).filter((x) => x.n > 0);
  const total = porGerar.length - incluidas.length;
  return { incluidas, fora: total ? `Ficam de fora ${total}: ${deFora.map((x) => `${x.n} ${x.m}`).join(", ")}.` : null };
}

/** Senhorios das cartas que ficariam sem remetente: a carta só precisa de uma morada (`faltaNoRemetente`). */
export function senhoriosSemMorada(raw: ContextoDasCartas["raw"], contractIds: string[]): string[] {
  const fracoes = new Set(raw.contracts.filter((c) => contractIds.includes(c.id)).map((c) => c.property_id));
  const comMorada = new Set(raw.landlords.filter((l) => l.address?.trim()).map((l) => l.id));
  const donos = [...fracoes].map((id) => raw.owners.filter((o) => o.property_id === id).map((o) => o.landlord_id))
    .filter((ids) => !ids.some((id) => comMorada.has(id)));
  const semMorada = new Set(donos.flat());
  return raw.landlords.filter((l) => semMorada.has(l.id)).map((l) => nomeProprio(l.name));
}

export function construirCarta(tipo: TipoDeCarta, dados: MinutaDados, query: QueryCarta) {
  if (tipo !== "acordo") return MINUTAS[tipo].construir(dados, dados.divida);
  return minutaAcordo(dados, { divida: dados.divida?.total ?? 0, ...planoDoAcordo(query, dados.hoje) });
}
