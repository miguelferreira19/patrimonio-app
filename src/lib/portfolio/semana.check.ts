import assert from "node:assert/strict";
import { lastMonthsKeys } from "../format";
import type { Contract, Payment, Property } from "../types";
import type { RawData } from "./load";
import { semanaDoSnapshot, type ReciboDaSemana } from "./semana";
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
const recibo = (contract_id: string, issue_date: string, over: Partial<ReciboDaSemana> = {}): ReciboDaSemana =>
  ({ contract_id, ref_month: MES, amount: 500, withholding: 0, issue_date, cancelled: false, ...over });

const snapshot = (hoje: string) => buildSnapshot(snapshotRaw(), new Date(`${hoje}T12:00:00Z`));

const snap = snapshot("2026-11-13");
{
  const s = semanaDoSnapshot(snap, [
    recibo("b", "2026-11-10", { amount: 500, withholding: 125 }), // há 3 dias: conta, líquido 375
    recibo("d", "2026-11-07", { amount: 200 }),                   // 6 dias: ainda dentro (7 dias com hoje)
    recibo("c", "2026-11-06"),                                    // há 7 dias: fora
    recibo("a", "2026-11-05"),                                    // há 8 dias: fora
    recibo("a", "2026-11-12", { cancelled: true }),               // anulado: não conta
    recibo("a", "2026-11-14"),                                    // do futuro: não conta
    recibo("a", null as unknown as string),                       // sem data de emissão
    recibo("zz", "2026-11-12"),                                   // contrato desconhecido
  ]);
  assert.equal(s.pagaram.inquilinos, 1, "b e d são o mesmo inquilino e agregam");
  assert.equal(s.pagaram.total, 575);
  assert.deepEqual(s.pagaram.pessoas, [{ chave: "nome:b", nome: "B", valor: 575 }]);
  assert.equal(s.atraso.inquilinos, 2, "a e c passaram a atraso em outubro (dia 8)");
  assert.equal(s.atraso.total, 800);
  assert.deepEqual(s.atraso.pessoas.map((p) => p.chave), ["nome:a", "nome:c"]);
  assert.equal(s.vazia, false);
}
{
  const fora = semanaDoSnapshot(snap, [recibo("b", "2026-11-06"), recibo("b", "2026-11-05")]);
  assert.equal(fora.pagaram.inquilinos, 0, "só há recibos com 7 ou mais dias");
}
{
  const manual: Payment = { id: "manual:b", contract_id: "b", ref_month: MES, amount: 500, received_date: null, method: "outro", source: "manual", notes: null };
  const s = semanaDoSnapshot({ ...snap, pagamentosRecentes: [...snap.pagamentosRecentes, manual] }, [recibo("b", "2026-11-10")]);
  assert.equal(s.pagaram.inquilinos, 0, "contrato-mês pago à mão não se conta outra vez pelo recibo");
}
{
  // Dia 8 vs dia 7: outubro passa a atraso a 8 de novembro, não a 7.
  assert.equal(semanaDoSnapshot(snapshot("2026-11-08"), []).atraso.inquilinos, 2);
  assert.equal(semanaDoSnapshot(snapshot("2026-11-14"), []).atraso.inquilinos, 2, "ainda dentro da janela");
  assert.equal(semanaDoSnapshot(snapshot("2026-11-15"), []).atraso.inquilinos, 0, "há 8 dias já era atraso");
  const antes = semanaDoSnapshot(snapshot("2026-11-07"), []);
  assert.equal(antes.atraso.inquilinos, 0, "a 7 de novembro o mês anterior ainda é por receber; setembro já era atraso");
  assert.equal(antes.vazia, true);
}
{
  // Um mês já pago não aparece: com a em dia até outubro só c fica em atraso.
  const raw = snapshotRaw();
  const extra = pagamentos(contrato("a", "p1"), "2026-10-01").filter((p) => p.ref_month > "2026-08-01");
  raw.payments = [...raw.payments, ...extra];
  raw.paymentsRecentes = [...raw.paymentsRecentes, ...extra];
  const s = semanaDoSnapshot(buildSnapshot(raw, new Date("2026-11-13T12:00:00Z")), []);
  assert.deepEqual(s.atraso.pessoas.map((p) => p.chave), ["nome:c"]);
}
// a: pago até agosto; b e d: mesmo inquilino "B", em dia; c: pago até setembro.
function snapshotRaw(): RawData {
  const [a, b, c, d] = [contrato("a", "p1"), contrato("b", "p2"), contrato("c", "p3", { rent: 300 }),
    contrato("d", "p4", { tenant_name: "B" })];
  const pagos = [...pagamentos(a, "2026-08-01"), ...pagamentos(b, MES), ...pagamentos(c, "2026-09-01"), ...pagamentos(d, MES)];
  return {
    properties: [propriedade("p1", "1-U-10-A", "1ESQ"), propriedade("p2", "1-U-10-B", "1DIR"),
      propriedade("p3", "1-U-20-A", "RCESQ"), propriedade("p4", "1-U-20-B", "RCDIR")],
    contracts: [a, b, c, d], payments: pagos, paymentsRecentes: pagos, receiptsRecentes: [], receiptsThisMonth: [],
    landlords: [], owners: [], benchmarks: [], expenses: [], rentUpdates: [], coefficients: [], orphanReceipts: 0,
    insightState: [], historicoCarregado: true,
  };
}
console.log("semana.check.ts: OK (janela de 7 dias, anulados, manuais, dia 8, agregação)");
