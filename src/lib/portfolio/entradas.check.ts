import assert from "node:assert/strict";
import { lastMonthsKeys } from "../format";
import type { Contract, Landlord, Payment, Property } from "../types";
import { entradasPorMes } from "./entradas";
import type { RawData } from "./load";
import { resumoDoSnapshot } from "./mes";
import { buildSnapshot } from "./snapshot";

const MES = "2026-11-01";
const contrato = (id: string, over: Partial<Contract> = {}): Contract => ({
  id, property_id: `p-${id}`, tenant_name: id.toUpperCase(), tenant_nif: null, pf_contract_no: null,
  start_date: "2020-01-01", end_date: null, rent: 500, due_day: 1, status: "ativo", notes: null, ...over,
});
const propriedade = (id: string): Property => ({
  id: `p-${id}`, name: id, address: "RUA DO ENSAIO Nº: 1", postal_code: null, municipality: null, parish: null,
  dicofre: null, typology: "T2", area_m2: null, vpt: null, vpt_year: null, matriz_article: `1-U-10-${id}`,
  status: "arrendado", notes: null,
});
const pagos = (c: Contract, ate: string, desde = "2024-01-01"): Payment[] => lastMonthsKeys(36, MES)
  .filter((m) => m <= ate && m >= desde)
  .map((ref_month) => ({ id: `${c.id}-${ref_month}`, contract_id: c.id, ref_month, amount: c.rent,
    received_date: `${ref_month.slice(0, 7)}-05`, method: "transferencia", source: "recibo", notes: null }));

// a: pago até agosto (deve set e out). v: deve há 12 meses (stale não, streak 12).
// z: sem recibos há mais de um ano (stale). k: meio mês pago em novembro.
// s: fonte parada (última emissão em agosto). n: fonte parada, contrato começado em outubro.
const [a, v, z, k] = [contrato("a"), contrato("v", { rent: 100 }), contrato("z"), contrato("k", { rent: 400 })];
const s = contrato("s", { rent: 300 });
const n = contrato("n", { rent: 200, start_date: "2026-10-15" });
// f: começa em dezembro, ainda não conta em novembro. x: cessado em 2026, pagou em 2025.
const f = contrato("f", { rent: 900, start_date: "2026-12-01" });
const x = contrato("x", { rent: 250, status: "cessado", end_date: "2026-03-31" });
const contratos = [a, v, z, k, s, n, f, x];
const payments = [
  ...pagos(a, "2026-08-01"), ...pagos(v, "2025-10-01"), ...pagos(z, "2025-01-01"),
  ...pagos(k, "2026-10-01"), ...pagos(s, "2026-07-01"),
  { ...pagos(k, MES)[0], id: "k-meio", ref_month: MES, amount: 100 },
];
const emissao = (c: Contract, landlord_id: string, issue_date: string) =>
  ({ contract_id: c.id, landlord_id, issue_date, ref_month: MES, amount: c.rent, pf_contract_no: null }) as unknown as
    RawData["receiptsRecentes"][number];
const raw: RawData = {
  properties: contratos.map((c) => propriedade(c.id)), contracts: contratos, payments, paymentsRecentes: payments,
  receiptsRecentes: [emissao(s, "l1", "2026-08-05"), emissao(n, "l1", "2026-08-05")].map((r) => ({ ...r, amount: 0, ref_month: "2020-01-01" })),
  receiptsThisMonth: [], landlords: [{ id: "l1", name: "Fonte Parada" } as Landlord], owners: [], benchmarks: [],
  expenses: [], rentUpdates: [], coefficients: [], orphanReceipts: 0, insightState: [], historicoCarregado: true,
};
const snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
assert.equal(snap.fontes[0]?.parada, true, "a fonte l1 está parada");
const h = snap.fontes[0].horizonte;

const r = entradasPorMes(snap);
assert.deepEqual(r.map((m) => m.mes), snap.meses);
const mes = (chave: string) => r.find((m) => m.mes === chave)!;
assert.deepEqual(r.slice(0, -1).map((m) => m.recebido), snap.fluxo.slice(0, -1).map((m) => m.recebido));

// Mês corrente: os mesmos baldes das Rendas.
const resumo = resumoDoSnapshot(snap);
const balde = (c: string) => resumo.cascata.baldes.find((b) => b.chave === c)!.valor;
assert.deepEqual(mes(MES), { mes: MES, recebido: balde("recebido"), emAtraso: 0,
  porReceber: balde("por_receber"), semRecibos: balde("sem_informacao") });
assert.equal(balde("sem_informacao"), 500, "s (300) e n (200)");

// O contrato que só começa em dezembro não conta em novembro.
assert.equal(resumo.total, 3, "a, v, k");
assert.equal(resumo.cascata.contratado.contratos, 5, "a, v, k, s, n");

// anoAnterior: só com histórico; soma, inclui o cessado, null quando não há pagamentos.
assert.ok(r.every((m) => m.anoAnterior === undefined));
const historico = payments.filter((p) => p.ref_month === "2025-11-01" || p.ref_month === "2025-12-01");
const comHistorico = entradasPorMes(snap, [...historico,
  { contract_id: x.id, ref_month: "2025-12-01", amount: 250 }]);
const anterior = (chave: string) => comHistorico.find((m) => m.mes === chave)!.anoAnterior;
const somaDe = (ref: string) => historico.filter((p) => p.ref_month === ref).reduce((t, p) => t + p.amount, 0);
assert.ok(somaDe("2025-11-01") > 0);
assert.equal(anterior(MES), somaDe("2025-11-01"));
assert.equal(anterior("2025-12-01"), null, "2024-12 não está no histórico dado");
assert.equal(entradasPorMes(snap, [{ contract_id: x.id, ref_month: "2024-12-01", amount: 250 }])
  .find((m) => m.mes === "2025-12-01")!.anoAnterior, 250, "contrato cessado conta");

const total = snap.arrears.summary.totalDebt;
const emAtraso = r.reduce((t, m) => t + m.emAtraso, 0);
assert.ok(emAtraso <= total + 0.01, "nunca passa a dívida total");
assert.ok(emAtraso > 0);
assert.equal(mes("2026-10-01").emAtraso, 600, "a (500) e v (100) em outubro");
assert.equal(mes("2026-09-01").emAtraso, 600);
assert.equal(mes(MES).emAtraso, 0, "o mês corrente nunca é atraso");

// Por receber só no corrente: a 500, v 100, k 400-100; z é stale e as fontes paradas não entram.
assert.equal(mes(MES).porReceber, 500 + 100 + 300);
assert.equal(r.filter((m) => m.porReceber > 0).length, 1);

// Sem recibos: depois do horizonte; n só a partir de outubro, quando começa.
for (const m of r.slice(0, -1)) {
  const esperado = m.mes <= h ? 0 : 300 + (m.mes >= "2026-10-01" ? 200 : 0);
  assert.equal(m.semRecibos, esperado, `semRecibos ${m.mes}`);
}
// Dias 1 a 7: outubro ainda não é atraso, mas também não está completo. É por receber.
const dia5 = entradasPorMes(buildSnapshot(raw, new Date("2026-11-05T12:00:00Z"))).find((m) => m.mes === "2026-10-01")!;
assert.deepEqual([dia5.emAtraso, dia5.porReceber], [0, 600]);
// Buraco com meses pagos depois: por esclarecer. Não é dívida, mas o mês não está completo.
const semSetembro = { ...raw, payments: payments.filter((p) => p.id !== "k-2026-09-01") };
const comBuraco = entradasPorMes(buildSnapshot({ ...semSetembro, paymentsRecentes: semSetembro.payments }, new Date("2026-11-13T12:00:00Z")));
const setembro = comBuraco.find((m) => m.mes === "2026-09-01")!;
assert.equal(setembro.incompleto, true);
assert.equal(setembro.emAtraso, 600, "não passou a dívida");
const soK = entradasPorMes(buildSnapshot({ ...raw, contracts: [k] }, new Date("2026-11-13T12:00:00Z")));
assert.equal(soK.find((m) => m.mes === "2026-09-01")!.incompleto, undefined, "um mês todo pago está completo");

// Quem pagou e saiu a meio do mês conta no que entrou, como nos outros meses.
const saiu = { ...x, id: "saiu", start_date: "2024-01-01", end_date: "2026-11-20" };
const pagou = [...payments, { ...pagos(k, MES)[0], id: "saiu-nov", contract_id: "saiu", ref_month: MES, amount: 250 }];
const comSaida = buildSnapshot({ ...raw, contracts: [...contratos, saiu], payments: pagou, paymentsRecentes: pagou }, new Date("2026-11-13T12:00:00Z"));
assert.equal(entradasPorMes(comSaida).at(-1)!.recebido, 350, "100 de k e 250 de quem saiu");

// Janeiro: a janela atravessa o ano e o mês corrente é o último.
const janeiro = entradasPorMes(buildSnapshot(raw, new Date("2027-01-10T12:00:00Z")), payments);
assert.equal(janeiro.at(-1)!.mes, "2027-01-01");
assert.equal(janeiro.at(-1)!.emAtraso, 0);
console.log("entradas.check.ts: OK (atraso na janela, por receber parcial, stale, fonte parada)");
