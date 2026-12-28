// Quanto entra por mês. Módulo PURO: lê o snapshot, sem queries.
import { isMonthSettled, toMonthKey } from "../arrears";
import { contractActiveInMonth, monthRoll, sum, type RollPayment } from "../calc";
import { addMonthsKey } from "../format";
import { mesVencido } from "../monthcell";
import type { MesDeEntradas } from "./graficos";
import { devedores } from "./inquilinos";
import { resumoDoSnapshot } from "./mes";
import type { Snapshot } from "./snapshot";

export type MesComAnterior = MesDeEntradas & {
  anoAnterior?: number | null;
  /** Falta alguma renda, mesmo que não seja dívida (por esclarecer: sem recibo, com meses pagos depois). */
  incompleto?: boolean;
};

/** Os 12 meses do snapshot, com o que entrou, o que está em atraso e o que não se sabe.
 *  Com `historico` (todos os pagamentos) junta o mesmo mês do ano anterior. */
export function entradasPorMes(snap: Snapshot, historico?: RollPayment[]): MesComAnterior[] {
  const meses: MesComAnterior[] = snap.meses.map((mes) => ({
    mes,
    recebido: snap.fluxo.find((f) => f.month === mes)?.recebido ?? 0,
    emAtraso: 0,
    porReceber: 0,
    semRecibos: 0,
  }));
  somarAtraso(snap, new Map(meses.map((m) => [m.mes, m])));
  somarFalta(snap, meses);
  usarCascata(snap, meses);
  if (historico) {
    for (const m of meses) m.anoAnterior = doAnoAnterior(snap, m.mes, historico);
  }
  return meses;
}

/** O que falta no mês corrente sai dos baldes do resumo do mês. O que entrou é o do `fluxo`, como
 *  nos outros meses: conta também quem pagou e saiu a meio do mês. */
function usarCascata(snap: Snapshot, meses: MesComAnterior[]): void {
  const resumo = resumoDoSnapshot(snap);
  const atual = meses.find((m) => m.mes === resumo.mes);
  if (!atual) return;
  const balde = Object.fromEntries(resumo.cascata.baldes.map((b) => [b.chave, b.valor]));
  Object.assign(atual, {
    emAtraso: 0,
    porReceber: balde.por_receber,
    semRecibos: balde.sem_informacao,
  });
}

/** Mesmo universo do `snap.fluxo`: todos os contratos, também cessados, das frações correntes.
 *  null quando não há nenhum pagamento nesse mês: não se sabe, não é zero. */
function doAnoAnterior(snap: Snapshot, mes: string, historico: RollPayment[]): number | null {
  const contratos = snap.correntes.flatMap((a) => a.contracts);
  const pagos = monthRoll(addMonthsKey(mes, -12), contratos, historico, new Map())
    .flatMap((r) => (r.payment ? [r.payment.amount] : []));
  return pagos.length ? sum(pagos) : null;
}

/** A dívida de cada contrato repartida pelos seus meses. O que cai antes da janela não entra. */
function somarAtraso(snap: Snapshot, porMes: Map<string, MesDeEntradas>): void {
  for (const c of devedores(snap).flatMap((d) => d.contratos)) {
    for (let i = 0; i < c.meses; i++) {
      const m = porMes.get(addMonthsKey(c.desde, i));
      if (m) m.emAtraso += c.divida / c.meses;
    }
  }
}

/** O que falta sem ser dívida: sem recibos (fonte parada, depois do horizonte dela) ou, nos dias
 *  1 a 7, o mês anterior ainda por receber (`mesVencido`). O mês corrente não passa por aqui
 *  (ver `usarCascata`). Mesma regra de "pago" do resumo do mês (mes.ts). */
function somarFalta(snap: Snapshot, meses: MesComAnterior[]): void {
  const fechados = meses.filter((m) => m.mes < `${snap.hoje.slice(0, 7)}-01`);
  const paradas = new Map(snap.fontes.filter((f) => f.parada).map((f) => [f.landlord.id, f.horizonte]));
  const pago = new Map<string, number>();
  for (const p of snap.pagamentosRecentes) {
    const chave = `${p.contract_id}|${toMonthKey(p.ref_month)}`;
    pago.set(chave, (pago.get(chave) ?? 0) + p.amount);
  }
  for (const a of snap.correntes) {
    const c = a.activeContract;
    if (!c || a.arrears?.stale) continue;
    const horizonte = paradas.get(snap.fonteDoContrato[c.id]);
    const esperado = snap.expectedByContract[c.id] ?? c.rent;
    for (const m of fechados) {
      const entrou = pago.get(`${c.id}|${m.mes}`) ?? 0;
      if (!contractActiveInMonth(c, m.mes) || isMonthSettled(entrou, esperado)) continue;
      const falta = horizonte ? m.mes > horizonte : !mesVencido(m.mes, snap.hoje);
      if (falta) m[horizonte ? "semRecibos" : "porReceber"] += Math.max(0, esperado - entrou);
      else if ((a.arrears?.cadence ?? 1) === 1) m.incompleto = true;
    }
  }
}
