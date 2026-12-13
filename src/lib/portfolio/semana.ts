// "ÚLTIMOS 7 DIAS" do Início: o que mudou desde a última vez que se abriu a app. Módulo PURO.
// Nada de contagens próprias: a dívida vem de `emAtrasoDaCarteira` (a fonte única) e os
// pagamentos registados à mão já substituíram o recibo no snapshot (`comPagamentosManuais`).

import { lastDueMonthKey } from "../arrears";
import type { Receipt } from "../types";
import { nomeProprio } from "../format";
import { mesVencido } from "../monthcell";
import { chaveDoInquilino } from "./inquilinos";
import { emAtrasoDaCarteira } from "./insights";
import type { Snapshot } from "./snapshot";

/** A janela são 7 dias CORRIDOS, hoje incluído: de hoje-6 a hoje. */
export const DIAS_DA_SEMANA = 7;

export type ReciboDaSemana = Pick<Receipt, "contract_id" | "ref_month" | "amount"> &
  Partial<Pick<Receipt, "issue_date" | "withholding" | "cancelled">>;

export interface PessoaDaSemana {
  /** Chave do inquilino (leva à ficha). */
  chave: string;
  nome: string;
  valor: number;
}

export interface GrupoDaSemana {
  inquilinos: number;
  total: number;
  /** Todos, do maior valor para o menor; quem mostra decide quantos. */
  pessoas: PessoaDaSemana[];
}

export interface Semana {
  pagaram: GrupoDaSemana;
  /** Contrato-mês que passou a estar em atraso nesta janela e continua por pagar. */
  atraso: GrupoDaSemana;
  vazia: boolean;
}

const cents = (n: number) => Math.round(n * 100);
const dia = (iso: string, delta: number) =>
  new Date(Date.parse(`${iso.slice(0, 10)}T12:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);

function agrupar(valores: Map<string, PessoaDaSemana>): GrupoDaSemana {
  const pessoas = [...valores.values()].map((p) => ({ ...p, valor: p.valor / 100 }))
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, "pt"));
  return { inquilinos: pessoas.length, total: pessoas.reduce((s, p) => s + cents(p.valor), 0) / 100, pessoas };
}

function somar(m: Map<string, PessoaDaSemana>, chave: string, nome: string, valor: number) {
  const p = m.get(chave);
  if (p) p.valor += cents(valor);
  else m.set(chave, { chave, nome, valor: cents(valor) });
}

export function semanaDoSnapshot(snap: Snapshot, recibos: ReciboDaSemana[]): Semana {
  const hoje = snap.hoje.slice(0, 10);
  const inicio = dia(hoje, -(DIAS_DA_SEMANA - 1));
  const inquilinoDe = new Map(snap.ativos.flatMap((a) => a.contracts.map((c) => [c.id, c] as const)));
  // Um contrato-mês pago à mão substitui o recibo: não se conta duas vezes o mesmo dinheiro.
  const manuais = new Set(snap.pagamentosRecentes.filter((p) => p.source === "manual")
    .map((p) => `${p.contract_id}|${p.ref_month.slice(0, 7)}`));

  const pagaram = new Map<string, PessoaDaSemana>();
  for (const r of recibos) {
    const emitido = r.issue_date?.slice(0, 10);
    const c = r.contract_id ? inquilinoDe.get(r.contract_id) : undefined;
    if (!c || r.cancelled || !emitido || emitido < inicio || emitido > hoje) continue;
    if (manuais.has(`${c.id}|${r.ref_month.slice(0, 7)}`)) continue;
    somar(pagaram, chaveDoInquilino(c), nomeProprio(c.tenant_name), r.amount - (r.withholding ?? 0));
  }

  // O mês que passou a vencer: o último vencido hoje, se há 7 dias ainda não o era (regra do dia 8).
  const atraso = new Map<string, PessoaDaSemana>();
  const novo = lastDueMonthKey(new Date(`${hoje}T12:00:00`));
  if (!mesVencido(novo, dia(hoje, -DIAS_DA_SEMANA))) {
    for (const r of emAtrasoDaCarteira(snap)) {
      const cel = r.months24.find((m) => m.month === novo);
      const c = inquilinoDe.get(r.contractId);
      if (!cel || !c || (cel.status !== "falta" && cel.status !== "parcial")) continue;
      somar(atraso, chaveDoInquilino(c), nomeProprio(c.tenant_name), cel.status === "parcial" ? cel.deficit : r.expectedRent);
    }
  }

  const g = { pagaram: agrupar(pagaram), atraso: agrupar(atraso) };
  return { ...g, vazia: g.pagaram.inquilinos === 0 && g.atraso.inquilinos === 0 };
}
