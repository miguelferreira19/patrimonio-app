// Contas de cada senhorio e da família. Puro: recebe a carteira já lida.
import { currentProperties } from "@/lib/calc";
import { expenseShare, quotaPctByProperty } from "@/lib/irs";
import { estaVaga, ocupadaSemContrato } from "@/lib/portfolio/imoveis";
import type { RawData } from "@/lib/portfolio/load";
import type { Ativo } from "@/lib/portfolio/snapshot";
import type { Landlord } from "@/lib/types";
import { senhoriosSemMorada } from "./morada";

export interface ContaDoSenhorio {
  landlord: Landlord;
  semMorada: boolean;
  /** Frações correntes: terrenos, rústicos e vendidos ficam fora. */
  nFracoes: number;
  arrendadas: number;
  vagas: number;
  outras: number;
  /** Por inteiro (ótica de família): a fração partilhada conta em cada titular. */
  rendaMensal: number;
  /** Recebido, despesas e líquido do ano são a parte dele, pela quota. */
  recebido: number;
  despesas: number;
  liquido: number;
  /** Média das quotas nas frações correntes; null sem frações. */
  quota: number | null;
  quotasDiferentes: boolean;
}

const centimos = (v: number) => Math.round(v * 100) / 100;

function somarPor<T>(linhas: T[], chave: (l: T) => string | undefined, valor: (l: T) => number) {
  const soma = new Map<string, number>();
  for (const l of linhas) {
    const k = chave(l);
    if (k !== undefined) soma.set(k, (soma.get(k) ?? 0) + valor(l));
  }
  return soma;
}

const total = (ids: Iterable<string>, por: Map<string, number>) =>
  Array.from(ids).reduce((s, id) => s + (por.get(id) ?? 0), 0);

/** O que o ano deu por fração, e a renda dos contratos ativos. */
function movimento(raw: RawData, ano: string) {
  // Recebido conta TODOS os contratos: um que cessou entretanto também recebeu.
  const fracaoDoContrato = new Map(raw.contracts.map((c) => [c.id, c.property_id]));
  const despesas = raw.expenses.filter((e) => e.expense_date.startsWith(ano));
  return {
    renda: somarPor(raw.contracts.filter((c) => c.status === "ativo"), (c) => c.property_id, (c) => c.rent),
    recebido: somarPor(raw.payments.filter((p) => p.ref_month.startsWith(ano)),
      (p) => fracaoDoContrato.get(p.contract_id), (p) => p.amount),
    despesas,
  };
}

type Movimento = ReturnType<typeof movimento>;

function contaDe(raw: RawData, landlord: Landlord, ativos: Map<string, Ativo>, mov: Movimento) {
  const quotas = quotaPctByProperty(raw.owners, landlord.id);
  const suas = Array.from(quotas.keys(), (id) => ativos.get(id)).filter((a): a is Ativo => !!a?.corrente);
  const ids = suas.map((a) => a.property.id);
  // O histórico corre sobre todas as frações dele, vendidas e terrenos incluídos.
  const recebido = centimos(Array.from(quotas).reduce((s, [id, q]) => s + (mov.recebido.get(id) ?? 0) * q / 100, 0));
  // `apenasRegistadas: false`: é análise de carteira, não o Anexo F.
  const despesas = centimos(mov.despesas.reduce((s, e) => s + expenseShare(e, landlord.id,
    e.property_id ? quotas.get(e.property_id) : undefined, { apenasRegistadas: false }), 0));
  const vagas = suas.filter(estaVaga).length;
  const arrendadas = suas.filter((a) => a.activeContract || ocupadaSemContrato(a)).length;
  return {
    landlord, nFracoes: suas.length, arrendadas, vagas, outras: suas.length - arrendadas - vagas,
    rendaMensal: centimos(total(ids, mov.renda)),
    recebido, despesas, liquido: centimos(recebido - despesas),
    quota: ids.length ? total(ids, quotas) / ids.length : null,
    quotasDiferentes: new Set(ids.map((id) => quotas.get(id))).size > 1,
  };
}

/** Somado sobre frações distintas, nunca sobre os senhorios (duplicava as partilhadas). */
function familiaDe(raw: RawData, mov: Movimento) {
  const todas = new Set(raw.owners.map((o) => o.property_id));
  const correntes = currentProperties(raw.properties).filter((p) => todas.has(p.id)).map((p) => p.id);
  const recebido = centimos(total(todas, mov.recebido));
  // Entram as das frações com titular e as de um senhorio sem fração (ex.: seguro pessoal).
  const despesas = centimos(mov.despesas
    .filter((e) => (e.property_id ? todas.has(e.property_id) : e.landlord_id !== null))
    .reduce((s, e) => s + e.amount, 0));
  return {
    correntes,
    nForaDoCorrente: todas.size - correntes.length,
    familia: {
      nFracoes: correntes.length, rendaMensal: centimos(total(correntes, mov.renda)),
      recebido, despesas, liquido: centimos(recebido - despesas),
    },
  };
}

export function contasDosSenhorios(raw: RawData, hoje: string, carteira: Ativo[]) {
  const ano = hoje.slice(0, 4);
  const mov = movimento(raw, ano);
  const ativos = new Map(carteira.map((a) => [a.property.id, a]));
  const semMorada = senhoriosSemMorada(raw.landlords, raw.owners);
  const faltam = new Set(semMorada.map((l) => l.id));
  // Primeiro os que têm frações, por renda mensal.
  const senhorios: ContaDoSenhorio[] = raw.landlords
    .map((l) => ({ ...contaDe(raw, l, ativos, mov), semMorada: faltam.has(l.id) }))
    .sort((a, b) => Number(b.nFracoes > 0) - Number(a.nFracoes > 0) || b.rendaMensal - a.rendaMensal);
  const { correntes, familia, nForaDoCorrente } = familiaDe(raw, mov);
  const titulares = somarPor(raw.owners, (o) => o.property_id, () => 1);
  return {
    ano, senhorios, familia, nForaDoCorrente, semMorada,
    partilhadas: correntes.some((id) => (titulares.get(id) ?? 0) > 1),
    // Tudo o que não entrou no total: sem fração nem senhorio, ou de fração sem titular.
    semAtribuicao: centimos(mov.despesas.reduce((s, e) => s + e.amount, 0) - familia.despesas),
  };
}

export type Contas = ReturnType<typeof contasDosSenhorios>;
