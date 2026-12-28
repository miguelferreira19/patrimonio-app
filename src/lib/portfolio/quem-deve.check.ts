import assert from "node:assert/strict";
import { lastMonthsKeys } from "../format";
import type { Contract, Payment, Property } from "../types";
import { emAtrasoDaCarteira } from "./insights";
import type { RawData } from "./load";
import { quemDeve } from "./quem-deve";
import { buildSnapshot } from "./snapshot";

const MES = "2026-11-01";
const contrato = (id: string, property_id: string, over: Partial<Contract> = {}): Contract => ({
  id, property_id, tenant_name: id.toUpperCase(), tenant_nif: null, pf_contract_no: null,
  start_date: "2020-01-01", end_date: null, rent: 500, due_day: 1, status: "ativo", notes: null, ...over,
});
const propriedade = (id: string, matriz: string, name: string): Property => ({
  id, name, address: "RUA DO ENSAIO Nº: 1", postal_code: null, municipality: null, parish: null, dicofre: null,
  typology: "T2", area_m2: null, vpt: null, vpt_year: null, matriz_article: matriz, status: "arrendado", notes: null,
});
const pagamentos = (c: Contract, ate: string): Payment[] => lastMonthsKeys(13, MES).filter((m) => m <= ate)
  .map((ref_month) => ({ id: `${c.id}-${ref_month}`, contract_id: c.id, ref_month, amount: c.rent,
    received_date: `${ref_month.slice(0, 7)}-05`, method: "transferencia", source: "recibo", notes: null }));

function snapshot(hoje: string) {
  const [a, b, c] = [contrato("a", "p1"), contrato("b", "p2"), contrato("c", "p3", { rent: 300 })];
  const pagos = [...pagamentos(a, "2026-08-01"), ...pagamentos(b, MES), ...pagamentos(c, "2026-09-01")];
  const raw: RawData = {
    properties: [propriedade("p1", "1-U-10-A", "1ESQ"), propriedade("p2", "1-U-10-B", "1DIR"), propriedade("p3", "1-U-20-A", "RCESQ")],
    contracts: [a, b, c], payments: pagos, paymentsRecentes: pagos, receiptsRecentes: [], receiptsThisMonth: [],
    landlords: [], owners: [], benchmarks: [], expenses: [], rentUpdates: [], coefficients: [], orphanReceipts: 0,
    insightState: [], historicoCarregado: true,
  };
  return buildSnapshot(raw, new Date(`${hoje}T12:00:00Z`));
}

{
  const snap = snapshot("2026-11-13");
  const q = quemDeve(snap);
  const total = emAtrasoDaCarteira(snap).reduce((s, r) => s + r.debt, 0);
  assert.equal(q.total, total, "o total é o da carteira");
  assert.equal(q.total, 1000 + 300);
  assert.equal(q.inquilinos, 2);
  assert.deepEqual(q.predios.map((p) => p.valor), [1000, 300], "ordenados por valor");
  assert.deepEqual(q.predios[0].linhas[0].meses, ["2026-09-01", "2026-10-01"]);
  assert.equal(q.predios[0].linhas[0].chave, "nome:a");
  assert.equal(q.predios[0].linhas[0].casa, snap.nomesCurtos.p1);
  assert.equal(q.predios.reduce((s, p) => s + p.valor, 0), q.total);
  assert.equal(q.pagos, 1);
  assert.equal(q.contratos, 3);
  assert.deepEqual(q.faltam.map((f) => [f.contratoId, f.valor]), [["a", 500], ["c", 300]], "quem falta: contratos menos pagos");
  assert.ok(q.faltam.every((f) => f.casa && f.chave.startsWith("nome:")));
  assert.equal(q.emDia, 0, "os dois prédios têm dívida");
}
console.log("quem-deve.check.ts: OK (total, ordem, meses e contagens)");
