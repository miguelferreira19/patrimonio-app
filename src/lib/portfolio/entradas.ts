// Quanto entra por mês. Módulo PURO: lê o snapshot, sem queries.
import { isMonthSettled, toMonthKey } from "../arrears";
import { contractActiveInMonth } from "../calc";
import { addMonthsKey } from "../format";
import type { MesDeEntradas } from "./graficos";
import { devedores } from "./inquilinos";
import type { Snapshot } from "./snapshot";

/** Os 12 meses do snapshot, com o que entrou, o que está em atraso e o que não se sabe. */
export function entradasPorMes(snap: Snapshot): MesDeEntradas[] {
  const meses: MesDeEntradas[] = snap.meses.map((mes) => ({
    mes,
    recebido: snap.fluxo.find((f) => f.month === mes)?.recebido ?? 0,
    emAtraso: 0,
    porReceber: 0,
    semRecibos: 0,
  }));
  somarAtraso(snap, new Map(meses.map((m) => [m.mes, m])));
  somarFalta(snap, meses);
  return meses;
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

/** O que falta sem ser dívida: por receber (mês corrente, fonte viva) ou sem recibos (parada).
 *  Mesmo universo e mesma regra de "pago" do resumo do mês (mes.ts). */
function somarFalta(snap: Snapshot, meses: MesDeEntradas[]): void {
  const mesCorrente = `${snap.hoje.slice(0, 7)}-01`;
  const paradas = new Map(snap.fontes.filter((f) => f.parada).map((f) => [f.landlord.id, f.horizonte]));
  const pago = new Map<string, number>();
  for (const p of snap.pagamentosRecentes) {
    const chave = `${p.contract_id}|${toMonthKey(p.ref_month)}`;
    pago.set(chave, (pago.get(chave) ?? 0) + p.amount);
  }
  for (const a of snap.correntes) {
    const c = a.activeContract;
    if (!c || a.arrears?.stale) continue;
    const esperado = snap.expectedByContract[c.id] ?? c.rent;
    const horizonte = paradas.get(snap.fonteDoContrato[c.id]);
    for (const m of meses) {
      const conta = horizonte ? m.mes > horizonte : m.mes === mesCorrente;
      if (!conta || !contractActiveInMonth(c, m.mes)) continue;
      const entrou = pago.get(`${c.id}|${m.mes}`) ?? 0;
      if (isMonthSettled(entrou, esperado)) continue;
      m[horizonte ? "semRecibos" : "porReceber"] += Math.max(0, esperado - entrou);
    }
  }
}
