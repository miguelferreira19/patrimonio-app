import assert from "node:assert/strict";
import { linhasDeRendas, mesesPorSaber, resumoDoMes, semInformacaoNoMes } from "./rendas";
import { monthStatement } from "../gestao";
import { buildSnapshot, type Snapshot } from "./snapshot";
import { chaveDoInquilino } from "./inquilinos";
import { emAtrasoDaCarteira } from "./insights";
import { lastMonthsKeys } from "../format";
import type { RawData } from "./load";
import type { Contract, Payment, Property } from "../types";

const HOJE = "2026-11-13";
const MES = "2026-11-01";
const FECHADOS = lastMonthsKeys(6, "2026-10-01");
function contrato(id: string, over: Partial<Contract> = {}): Contract {
  return {
    id, property_id: `p-${id}`, tenant_name: id, tenant_nif: null, pf_contract_no: null,
    start_date: "2020-01-01", end_date: null, rent: 500, due_day: 1,
    status: "ativo", notes: null, ...over,
  };
}
function propriedade(id: string): Property {
  return {
    id, name: `Fração ${id}`, address: null, postal_code: null, municipality: null,
    parish: null, dicofre: null, typology: "T2", area_m2: null, vpt: null, vpt_year: null,
    matriz_article: null, status: "arrendado", notes: null,
  };
}
function pagamentos(c: Contract): Payment[] {
  return lastMonthsKeys(13, MES).map((ref_month) => ({
    id: `${c.id}-${ref_month}`, contract_id: c.id, ref_month, amount: c.rent,
    received_date: `${ref_month.slice(0, 7)}-05`, method: "transferencia", source: "recibo", notes: null,
  }));
}
function snapshot(contratos: Contract[], pagos = contratos.flatMap(pagamentos), over: Partial<RawData> = {}): Snapshot {
  return buildSnapshot({
    properties: [...new Set(contratos.map((c) => c.property_id))].map(propriedade),
    contracts: contratos, payments: pagos, paymentsRecentes: pagos, receiptsRecentes: [],
    receiptsThisMonth: [], landlords: [], owners: [], benchmarks: [], expenses: [],
    rentUpdates: [], coefficients: [], orphanReceipts: 0, insightState: [], historicoCarregado: true,
    ...over,
  }, new Date(`${HOJE}T12:00:00Z`));
}
function linha(snap: Snapshot, c: Contract) {
  const encontrada = linhasDeRendas(snap).find((l) => l.chave === chaveDoInquilino(c));
  assert.ok(encontrada);
  return encontrada;
}
{
  const snap = snapshot([]);
  assert.deepEqual(linhasDeRendas(snap), []);
  assert.deepEqual(resumoDoMes(snap), {
    pagas: 0, total: 0, recebido: 0, porReceber: 0, emAtraso: 0,
    inquilinosEmAtraso: 0, semInformacao: 0,
  });
  const c1 = contrato("Ana");
  const c2 = contrato("Bruno");
  const calmo = snapshot([c1, c2]);
  assert.ok(linhasDeRendas(calmo).every((l) => l.estado === "paga"));
  assert.deepEqual(resumoDoMes(calmo), {
    pagas: 2, total: 2, recebido: 1000, porReceber: 0, emAtraso: 0,
    inquilinosEmAtraso: 0, semInformacao: 0,
  });
  const esperado = structuredClone(calmo);
  linhasDeRendas(calmo);
  resumoDoMes(calmo);
  assert.deepEqual(calmo, esperado, "não altera o snapshot");
}

{
  const a = contrato("a", { tenant_name: "Ana", tenant_nif: "1" });
  const b = contrato("b", { tenant_name: "ANA", tenant_nif: "1", rent: 300 });
  const c = contrato("c", { tenant_name: "Bruno", rent: 450 });
  const pagos = [...pagamentos(a).filter((p) => p.ref_month < "2026-09-01"),
    ...pagamentos(b), ...pagamentos(c).filter((p) => p.ref_month < "2026-10-01")];
  const snap = snapshot([a, b, c], pagos);
  const linhas = linhasDeRendas(snap);
  assert.equal(linhas.length, 2, "dois contratos do mesmo NIF dão uma linha");
  assert.equal(linha(snap, a).estado, "em_atraso");
  assert.equal(linha(snap, a).rendaMensal, 800);
  assert.equal(linha(snap, a).fracoes.length, 2);
  assert.equal(linha(snap, a).mesesEmAtraso, 2);
  assert.equal(linha(snap, a).desde, "2026-09-01");
  assert.deepEqual(linha(snap, a).mesesEmFalta, ["2026-09-01", "2026-10-01"], "os meses em falta, por ordem");
  assert.equal(linha(snap, a).ultimoMesPago, "2026-11-01", "o mais recente entre os contratos do inquilino");
  assert.deepEqual(linhas[1].mesesEmFalta, ["2026-10-01"]);
  const total = emAtrasoDaCarteira(snap).reduce((acc, r) => acc + r.debt, 0);
  assert.equal(linhas.reduce((acc, l) => acc + l.valorEmAtraso, 0), total);
  assert.equal(resumoDoMes(snap).emAtraso, total);
  assert.equal(resumoDoMes(snap).inquilinosEmAtraso, 2);
  assert.equal(linhas[0].valorEmAtraso, 1000);
  assert.equal(linhas[1].valorEmAtraso, 450);
  assert.deepEqual(linhas[0].tira.map((m) => m.chave), lastMonthsKeys(12, MES));
  assert.equal(linhas[0].tira.find((m) => m.chave === "2026-09-01")?.estado, "atraso",
    "o pagamento do outro contrato não esconde o mês em atraso");
}

{
  const c = contrato("fonte-parada");
  const snap = snapshot([c], pagamentos(c).filter((p) => p.ref_month <= "2026-07-01"), {
    landlords: [{ id: "senhorio", name: "Fonte", nif: null, notes: null }],
    receiptsRecentes: [{ contract_id: c.id, ref_month: "2026-07-01", amount: 500,
      landlord_id: "senhorio", issue_date: "2026-07-05" }],
  });
  assert.equal(linha(snap, c).estado, "sem_informacao");
  assert.equal(linha(snap, c).tira.at(-1)?.estado, "sem_info");
  assert.equal(linha(snap, c).valorEmAtraso, 0);
  assert.equal(resumoDoMes(snap).porReceber, 0);
  assert.equal(resumoDoMes(snap).semInformacao, 1, "contagem de rendas sem informação");
  const outro = contrato("outro", { tenant_name: c.tenant_name });
  const combinado = snapshot([c, outro], [...snap.pagamentosRecentes, ...pagamentos(outro)], {
    landlords: snap.fontes.map((f) => f.landlord),
    receiptsRecentes: [{ contract_id: c.id, ref_month: "2026-07-01", amount: 500,
      landlord_id: "senhorio", issue_date: "2026-07-05" }],
  });
  assert.equal(linha(combinado, c).estado, "sem_informacao", "pior que paga ou por receber");
}

{
  const c = contrato("antigo");
  const outro = contrato("atual");
  const velho = pagamentos(c).slice(0, 1).map((p) => ({ ...p, ref_month: "2024-01-01" }));
  const snap = snapshot([c, outro], [...velho, ...pagamentos(outro)]);
  assert.equal(snap.ativos.find((a) => a.activeContract?.id === c.id)?.arrears?.stale, true);
  assert.equal(linha(snap, c).estado, "sem_informacao");
  assert.equal(linha(snap, c).valorEmAtraso, 0);
  assert.equal(resumoDoMes(snap).porReceber, 0);
  assert.equal(resumoDoMes(snap).emAtraso, 0);
  assert.equal(resumoDoMes(snap).total, 1, "stale fica fora das rendas esperadas");
  assert.ok(linha(snap, c).tira.every((m) => m.estado === "sem_info"));
}

{
  const c = contrato("faixa");
  const snap = snapshot([c]);
  const mes = snap.ativos[0].faixa.find((m) => m.month === FECHADOS[0])!;
  mes.paid = 0;
  mes.status = "futuro";
  assert.equal(linha(snap, c).tira.find((m) => m.chave === FECHADOS[0])?.estado, "sem_info",
    "reutiliza a faixa, mesmo que pagamentosRecentes tenha outro valor");
  assert.equal(linha(snap, c).tira.at(-1)?.estado, "pago", "o mês corrente vem dos pagamentos recentes");
  const novo = contrato("novo", { start_date: MES });
  assert.equal(linha(snapshot([novo], []), novo).tira[0].estado, "fora");
  assert.equal(linha(snapshot([novo], []), novo).tira.at(-1)?.estado, "por_receber");
  const comInicio = (start_date: string | null) =>
    linhasDeRendas(snapshot([contrato("inicio", { start_date })], [])).length;
  assert.equal(comInicio(`${MES.slice(0, 7)}-28`), 1, "começa ainda este mês");
  assert.equal(comInicio(null), 1, "sem data de início conta");
  assert.equal(comInicio("2099-01-01"), 0, "contrato futuro não é renda atual");
}

{
  const nomes = ["Zélia", "Álvaro", "Carla", "Bruno"];
  const contratos = nomes.map((nome) => contrato(nome, { tenant_name: nome }));
  const snap = snapshot(contratos, contratos.flatMap((c, i) => pagamentos(c).filter((p) => i < 2 || p.ref_month !== MES)));
  const linhas = linhasDeRendas(snap);
  assert.deepEqual(linhas.map((l) => l.estado), ["por_receber", "por_receber", "paga", "paga"]);
  assert.deepEqual(linhas.map((l) => l.nome), ["Bruno", "Carla", "Álvaro", "Zélia"]);
  const antigo = contrato("cessado", { status: "cessado" });
  assert.deepEqual(linhasDeRendas(snapshot([antigo])), [], "não lista antigos inquilinos como rendas atuais");
  const vendido = snapshot([contratos[0]]);
  vendido.correntes = [];
  assert.deepEqual(linhasDeRendas(vendido), [], "só imóveis correntes");
}

// O mesmo estado do mês corrente nas Rendas e no extrato, com a fonte parada e com um contrato stale.
function noExtrato(snap: Snapshot, c: Contract, month: string) {
  return monthStatement({
    contract: c, month, today: snap.hoje, horizon: "2026-11-01", updates: [], receipts: [], movements: [],
    allocations: [], confirmations: [], semInformacao: semInformacaoNoMes(snap)(c.id, month),
  }).status;
}
{
  const c = contrato("parada");
  const snap = snapshot([c], pagamentos(c).filter((p) => p.ref_month <= "2026-07-01"), {
    landlords: [{ id: "senhorio", name: "Fonte", nif: null, notes: null }],
    receiptsRecentes: [{ contract_id: c.id, ref_month: "2026-07-01", amount: 500,
      landlord_id: "senhorio", issue_date: "2026-07-05" }],
  });
  assert.equal(noExtrato(snap, c, MES), linha(snap, c).tira.at(-1)?.estado);
  assert.equal(noExtrato(snap, c, MES), "sem_info", "o mês corrente de uma fonte parada não é por receber");
  assert.equal(semInformacaoNoMes(snap)(c.id, "2026-07-01"), false, "até ao horizonte da fonte sabe-se");

  const antigo = contrato("antigo"), atual = contrato("atual");
  const comStale = snapshot([antigo, atual],
    [{ ...pagamentos(antigo)[0], ref_month: "2024-01-01" }, ...pagamentos(atual)]);
  assert.equal(noExtrato(comStale, antigo, "2026-09-01"), "sem_info", "stale não é atraso");
  assert.equal(noExtrato(comStale, antigo, MES), linha(comStale, antigo).tira.at(-1)?.estado);
  assert.equal(noExtrato(comStale, atual, "2026-09-01"), "atraso", "fonte viva sem recibo continua atraso");
}

// Meses por saber, a partir da tira.
{
  const tira = (...meses: string[]) => [{ chave: "2025-01-01", estado: "pago" as const },
    ...meses.map((chave) => ({ chave, estado: "sem_info" as const }))];
  assert.equal(mesesPorSaber(tira("2026-08-01", "2026-09-01", "2026-10-01", "2026-11-01"), HOJE),
    "4 meses por saber: ago a nov");
  assert.equal(mesesPorSaber(tira("2026-11-01"), HOJE), "1 mês por saber: nov");
  assert.equal(mesesPorSaber(tira("2026-08-01", "2026-10-01", "2026-11-01"), HOJE), "3 meses por saber: ago, out e nov");
  assert.equal(mesesPorSaber(tira("2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01"), "2027-02-10"),
    "4 meses por saber: nov 2026 a fev 2027");
  assert.equal(mesesPorSaber(tira(), HOJE), null);
}

{
  const c = contrato("curta", { property_id: "p1" });
  const snap = snapshot([c]);
  snap.nomesCurtos = { p1: "Ensaio 1" };
  assert.deepEqual(linha(snap, c).fracoesCurtas, ["Ensaio 1"]);
}

console.log("rendas.check.ts: OK (resumo, atraso único, agrupamento, fontes, meses em falta e tira)");
