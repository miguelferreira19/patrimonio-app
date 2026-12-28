import { toMonthKey } from "../arrears";
import { contractActiveInMonth } from "../calc";
import { addMonthsKey, endOfMonthISO, lastMonthsKeys, monthLabel, nomeProprio } from "../format";
import { estadoDoMes, mesVencido, monthCellStatus, porEsclarecer, type EstadoMes, type MonthCellData } from "../monthcell";
import { chaveDoInquilino, devedores, type Devedor } from "./inquilinos";
import { fontesParadas } from "./insights";
import { resumoDoSnapshot } from "./mes";
import { nomeDaFracao } from "./predios";
import type { Ativo, Snapshot } from "./snapshot";

export type EstadoRenda = "em_atraso" | "por_receber" | "paga" | "sem_informacao";
export type LinhaDeRenda = {
  chave: string; nome: string; fracoes: string[]; estado: EstadoRenda;
  /** Os nomes de `fracoes` em curto, só para listas. */
  fracoesCurtas?: string[];
  valorEmAtraso: number; mesesEmAtraso: number; desde: string | null;
  /** Os meses em falta ("YYYY-MM-01"), por ordem; vazio se não deve nada. */
  mesesEmFalta: string[];
  /** Último mês pago de algum contrato ativo, para o "Em dia · último mês pago". */
  ultimoMesPago: string | null;
  rendaMensal: number; tira: Array<{ chave: string; estado: EstadoMes }>;
};

const ORDEM_ESTADO: Record<EstadoRenda, number> = {
  em_atraso: 0, por_receber: 1, sem_informacao: 2, paga: 3,
};
const PIOR_MES: EstadoMes[] = ["atraso", "por_esclarecer", "sem_info", "por_receber", "pago", "fora"];
type Contexto = ReturnType<typeof contexto>;

/** O mês não se sabe: contrato sem recibos há muito, histórico por carregar ou fonte parada antes
 *  desse mês. A mesma regra nas Rendas e no extrato; o pago e o fora decidem-se antes. */
export function semInformacaoNoMes(snap: Snapshot): (contractId: string, mes: string) => boolean {
  const horizontes = new Map(fontesParadas(snap).map((f) => [f.landlord.id, f.horizonte]));
  const stale = new Set(snap.arrears.rows.filter((r) => r.stale).map((r) => r.contractId));
  return (contractId, mes) => {
    const horizonte = horizontes.get(snap.fonteDoContrato[contractId]);
    return stale.has(contractId) || !snap.historicoCarregado || (horizonte !== undefined && mes > horizonte);
  };
}

/** "4 meses por saber: ago a nov", a partir dos meses sem informação da tira; null se não há. */
export function mesesPorSaber(tira: LinhaDeRenda["tira"], hoje: string): string | null {
  const meses = tira.filter((m) => m.estado === "sem_info").map((m) => m.chave);
  if (!meses.length) return null;
  const comAno = meses.some((m) => m.slice(0, 4) !== hoje.slice(0, 4));
  const nomes = meses.map((m) => monthLabel(m, comAno));
  const seguidos = meses.every((m, i) => i === 0 || m === addMonthsKey(meses[i - 1], 1));
  const lista = nomes.length === 1 ? nomes[0]
    : seguidos ? `${nomes[0]} a ${nomes.at(-1)}`
    : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
  return `${meses.length} ${meses.length === 1 ? "mês" : "meses"} por saber: ${lista}`;
}

function contexto(snap: Snapshot) {
  const atual = toMonthKey(snap.hoje);
  const pagos = new Map<string, Map<string, number>>();
  for (const p of snap.pagamentosRecentes) {
    const meses = pagos.get(p.contract_id) ?? new Map<string, number>();
    const mes = toMonthKey(p.ref_month);
    meses.set(mes, (meses.get(mes) ?? 0) + p.amount);
    pagos.set(p.contract_id, meses);
  }
  return {
    atual, pagos,
    meses: lastMonthsKeys(12, atual),
    fechados: lastMonthsKeys(6, addMonthsKey(atual, -1)),
    faixas: new Map(snap.correntes.flatMap((a) => a.activeContract
      ? [[a.activeContract.id, new Map(a.faixa.map((m) => [m.month, m]))] as const] : [])),
    fontes: new Map(snap.fontes.map((f) => [f.landlord.id, f])),
    semInformacao: semInformacaoNoMes(snap),
  };
}

function dadosDoMes(a: Ativo, mes: string, snap: Snapshot, ctx: Contexto): MonthCellData {
  const c = a.activeContract!;
  const existente = ctx.faixas.get(c.id)?.get(mes);
  if (existente) return existente;
  const paid = ctx.pagos.get(c.id)?.get(mes) ?? 0;
  const expected = snap.expectedByContract[c.id] ?? c.rent;
  const fonte = ctx.fontes.get(snap.fonteDoContrato[c.id]);
  const horizon = fonte && snap.horizon && fonte.horizonte < snap.horizon ? fonte.horizonte : snap.horizon;
  return { month: mes, paid, expected, status: monthCellStatus({
    month: mes, paid, expected, horizon, activeInMonth: contractActiveInMonth(c, mes),
  }) };
}

function estadoDoContrato(a: Ativo, mes: string, snap: Snapshot, ctx: Contexto): EstadoMes {
  const celula = dadosDoMes(a, mes, snap, ctx);
  const estado = estadoDoMes({
    paid: celula.paid, expected: celula.expected, activeInMonth: celula.status !== "fora",
    vencido: mesVencido(mes, snap.hoje), conhecido: celula.status !== "futuro" && snap.historicoCarregado,
    pagoDepois: porEsclarecer(mes, a.arrears?.lastPaidMonth),
  });
  if (estado === "pago" || estado === "fora") return estado;
  return ctx.semInformacao(a.activeContract!.id, mes) ? "sem_info" : estado;
}

function piorEstado(ativos: Ativo[], mes: string, snap: Snapshot, ctx: Contexto): EstadoMes {
  return ativos.map((a) => estadoDoContrato(a, mes, snap, ctx))
    .reduce((pior, estado) => PIOR_MES.indexOf(estado) < PIOR_MES.indexOf(pior) ? estado : pior, "fora");
}

function ultimoMesPago(ativos: Ativo[]): string | null {
  const meses = ativos.flatMap((a) => a.arrears?.lastPaidMonth ? [a.arrears.lastPaidMonth] : []);
  return meses.length ? meses.sort().at(-1)! : null;
}

function linhaDoInquilino(
  chave: string, ativos: Ativo[], devedor: Devedor | undefined,
  snap: Snapshot, ctx: Contexto,
): LinhaDeRenda {
  const ordenados = [...ativos].sort((a, b) =>
    (b.activeContract!.start_date ?? "").localeCompare(a.activeContract!.start_date ?? ""));
  const mes = piorEstado(ativos, ctx.atual, snap, ctx);
  const estado: EstadoRenda = devedor ? "em_atraso" : mes === "sem_info" || mes === "fora"
    ? "sem_informacao" : mes === "por_receber" ? "por_receber" : "paga";
  const rendaMensal = ativos.reduce((soma, a) => soma + a.activeContract!.rent, 0);
  return {
    chave, nome: nomeProprio(ordenados[0].activeContract!.tenant_name),
    fracoes: [...new Set(ordenados.map((a) => nomeDaFracao(a.property)))], estado,
    fracoesCurtas: [...new Set(ordenados.map((a) => snap.nomesCurtos[a.property.id] ?? nomeDaFracao(a.property)))],
    valorEmAtraso: devedor?.divida ?? 0,
    mesesEmAtraso: devedor ? Math.max(...devedor.contratos.map((c) => c.meses)) : 0,
    desde: devedor?.desde ?? null, mesesEmFalta: devedor?.mesesEmFalta ?? [],
    ultimoMesPago: ultimoMesPago(ativos), rendaMensal,
    tira: ctx.meses.map((chave) => ({ chave, estado: piorEstado(ativos, chave, snap, ctx) })),
  };
}

export function linhasDeRendas(snap: Snapshot): LinhaDeRenda[] {
  const ctx = contexto(snap);
  const porInquilino = new Map<string, Ativo[]>();
  const fimDoMes = endOfMonthISO(ctx.atual);
  for (const a of snap.correntes) {
    // Um contrato assinado para o futuro ainda não tem renda para receber.
    if (!a.activeContract || (a.activeContract.start_date ?? "") > fimDoMes) continue;
    const chave = chaveDoInquilino(a.activeContract);
    const ativos = porInquilino.get(chave) ?? [];
    ativos.push(a);
    porInquilino.set(chave, ativos);
  }
  const dividas = new Map(devedores(snap).map((d) => [d.chave, d]));
  return [...porInquilino].map(([chave, ativos]) =>
    linhaDoInquilino(chave, ativos, dividas.get(chave), snap, ctx))
    .sort((a, b) => ORDEM_ESTADO[a.estado] - ORDEM_ESTADO[b.estado]
      || (a.estado === "em_atraso" ? b.valorEmAtraso - a.valorEmAtraso : 0)
      || a.nome.localeCompare(b.nome, "pt"));
}

export function resumoDoMes(snap: Snapshot): {
  pagas: number; total: number; recebido: number; porReceber: number;
  emAtraso: number; inquilinosEmAtraso: number; semInformacao: number;
} {
  const mes = resumoDoSnapshot(snap);
  return {
    pagas: mes.pagos, total: mes.total, recebido: mes.recebido, porReceber: mes.porReceber,
    emAtraso: mes.atraso.valor, inquilinosEmAtraso: devedores(snap).length,
    semInformacao: mes.porSaber.contratos,
  };
}
