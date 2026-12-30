// Self-check de decidir.ts, com dados sintéticos.
import assert from "node:assert/strict";
import type { RawData } from "./load";
import { buildSnapshot } from "./snapshot";
import { rendaComCoeficientes, rentUpdateEligibility } from "../calc";
import { COEFICIENTES_OFICIAIS } from "../rent";
import type { Contract } from "../types";
import { ativo } from "./ativo-ensaio";
import { cartasPorFazer, rendasBaratas } from "./baratas";
import { decisoesDeRenda, diferencaPossivel } from "./decidir";
import type { Ativo, Snapshot } from "./snapshot";

const HOJE = "2026-12-30";
type Opcoes = Parameters<typeof ativo>[1] & { inicio?: string; antigos?: string[] };

/** A elegibilidade verdadeira, para os coeficientes e a caducidade serem os de calc.ts. */
function casa(id: string, o: Opcoes = {}): Ativo {
  const a = ativo(id, { renda: 300, ...o });
  const c = Object.assign(a.activeContract!, { start_date: o.inicio ?? "2020-03-01", status: "ativo" });
  a.contracts = [c, ...(o.antigos ?? []).map((d) => ({ ...c, id: `v${d}`, start_date: d, status: "cessado" }) as Contract)];
  a.rendaAtualizavel = rentUpdateEligibility(c, [], [...COEFICIENTES_OFICIAIS], HOJE);
  return a;
}
const snap = (correntes: Ativo[], extra: object = {}) =>
  ({ hoje: HOJE, correntes, insightState: [], fontes: [], fonteDoContrato: {}, arrears: { rows: [] }, ...extra }) as unknown as Snapshot;
const c = (v: number) => Math.round(v * 100);
const linhaDe = (s: Snapshot, id: string) => decisoesDeRenda(s).linhas.find((l) => l.contratoId === id)!;

const vazio = decisoesDeRenda(snap([]));
assert.deepEqual([vazio.linhas, vazio.porFazer, vazio.caduca, vazio.cincoAnos, vazio.liquidoAno],
  [[], { n: 0, mes: 0 }, null, [], [0, 0]]);

// Identidade ao cêntimo com cartasPorFazer, com cêntimos partidos e anos por aplicar.
const casas = [casa("1", { renda: 333.33 }), casa("2", { renda: 412.77, inicio: "2023-05-01" }),
  casa("3", { renda: 199.99 }), casa("4", { inicio: "2026-06-01" })];
const carteira = snap(casas);
const d = decisoesDeRenda(carteira);
const esperado = cartasPorFazer(rendasBaratas(carteira).cartas, []);
assert.deepEqual(d.porFazer, { n: esperado.porFazer.length, mes: esperado.mes });
assert.equal(d.porFazer.n, 3);
assert.equal(c(d.soEsteAno) + c(d.anosPorAplicar), c(d.porFazer.mes));
assert.ok(d.soEsteAno > 0 && d.anosPorAplicar > 0);
assert.deepEqual(d.linhas.map((l) => l.contratoId), ["c2", "c1", "c3", "c4"], "por ganho, espera no fim");

const l = linhaDe(carteira, "c1");
assert.equal(l.veredito, "sobe");
assert.equal(l.nova, l.carta!.nova);
assert.equal(l.soEsteAno, rendaComCoeficientes(333.33, [{ year: 2027, coefficient: 1.0256 }]));
assert.equal(c(l.ganhoMes), c(l.nova!) - 33333);
assert.equal(l.mesesParaPagarUmVazio, Math.ceil(l.nova! / l.ganhoMes));
assert.deepEqual(l.taxas, [0.1, 0.28]);
assert.deepEqual(linhaDe(snap([casa("8", { typology: "Loja" })]), "c8").taxas, [0.28, 0.28]);
assert.deepEqual(linhaDe(snap([casa("8", { renda: 2300 })]), "c8").taxas, [0.28, 0.28], "nova renda acima de 2300");

const espera = linhaDe(carteira, "c4");
assert.deepEqual([espera.veredito, espera.nova, espera.soEsteAno, espera.ganhoMes, espera.carta, espera.mesesParaPagarUmVazio],
  ["espera", null, null, 0, null, null]);
assert.equal(espera.desde, "2027-06-01");
assert.equal(d.porVeredito.sobe.n, 3);
assert.equal(c(d.porVeredito.sobe.mes), c(d.porFazer.mes));
assert.deepEqual(d.porVeredito.espera, { n: 1, mes: 0 });

const ganhoAnual = c(d.porFazer.mes) * 12;
assert.equal(c(d.liquidoAno[0]), Math.round(ganhoAnual * 0.72));
assert.equal(c(d.liquidoAno[1]), Math.round(ganhoAnual * 0.9));
assert.deepEqual(d.cincoAnos.map((x) => x.ano), [2027, 2028, 2029, 2030, 2031]);
assert.equal(c(d.cincoAnos[0]!.parado), (33333 + 41277 + 19999) * 12);
assert.equal(c(d.cincoAnos[4]!.parado), c(d.cincoAnos[0]!.parado));
assert.equal(c(d.cincoAnos[0]!.subir - d.cincoAnos[0]!.parado), ganhoAnual);
const segundo = d.linhas.slice(0, 3).reduce((s, x) => s + c(rendaComCoeficientes(x.nova!, [{ year: 2027, coefficient: 1.0256 }])), 0);
assert.equal(c(d.cincoAnos[1]!.subir), segundo * 12);

// Caducidade: a data mais próxima, sem contar o coeficiente do ano em que a renda vale.
const antiga = casa("1", { renda: 500 });
const cd = decisoesDeRenda(snap([antiga])).caduca!;
const coefs = antiga.rendaAtualizavel!.coeficientes;
const data = coefs.filter((x) => x.year !== 2027).map((x) => x.caduca).sort()[0];
assert.equal(cd.data, data);
assert.equal(cd.rendas, 1);
assert.equal(c(cd.mes), c(antiga.rendaAtualizavel!.suggestedRent!) - c(rendaComCoeficientes(500, coefs.filter((x) => x.caduca !== data))));
assert.ok(cd.mes > 0);
assert.equal(decisoesDeRenda(snap([casa("5", { inicio: "2026-01-01" })])).caduca, null, "só o coeficiente do ano");

// Precedência: dívida antes de confirmar, confirmar antes de subir.
const parada = { fonteDoContrato: { c1: "h" }, fontes: [{ parada: true, landlord: { id: "h" }, horizonte: "2026-07-01" }] };
assert.equal(linhaDe(snap([casa("1")], parada), "c1").veredito, "confirma");
const deve = { rows: [{ contractId: "c1", debt: 300, severity: "atencao" }] };
assert.equal(linhaDe(snap([casa("1")], { ...parada, arrears: deve }), "c1").veredito, "divida");

// As cartas já feitas ficam fora das linhas.
const subject = rendasBaratas(carteira).cartas.find((x) => x.contratoId === "c1")!.chaveFeito;
const feita = decisoesDeRenda(snap(casas, { insightState: [{ kind: "prazo", subject, dismissed_at: HOJE }] }));
assert.equal(feita.feitas, 1);
assert.equal(feita.comCartaFeita.length, 1);
assert.equal(feita.porFazer.n, 2);
assert.ok(!feita.linhas.some((x) => x.contratoId === "c1"));

// Contrato novo: mediana 7 €/m² × 100 m² = 700 €. Início fora do período para não haver teto.
const novo = (o: Opcoes) => linhaDe(snap([casa("9", { inicio: "2024-01-01", ...o })]), "c9").novoContrato;
assert.equal(novo({})!.teto, null);
assert.equal(novo({})!.possivel, 700);
assert.equal(novo({ antigos: ["2018-10-06"] })!.teto, null);
assert.notEqual(novo({ antigos: ["2018-10-07"] })!.teto, null);
assert.notEqual(novo({ antigos: ["2023-10-06"] })!.teto, null);
assert.equal(novo({ antigos: ["2023-10-07"] })!.teto, null);
// Teto pela última renda: os coeficientes recuperáveis e mais 2%, para baixo ao cêntimo.
const comTeto = casa("9", { inicio: "2024-01-01", antigos: ["2019-01-01"] });
const pelaUltima = Math.floor(c(rendaComCoeficientes(300, comTeto.rendaAtualizavel!.coeficientes)) * 102 / 100) / 100;
assert.equal(linhaDe(snap([comTeto]), "c9").novoContrato!.teto, pelaUltima);
// 1,02 exato, sem coeficientes publicados: 300 dá 306,00.
const semCoeficientes = casa("9", { antigos: ["2019-01-01"] });
semCoeficientes.rendaAtualizavel = rentUpdateEligibility(semCoeficientes.activeContract!, [], [], HOJE);
const semSubida = linhaDe(snap([semCoeficientes]), "c9");
assert.deepEqual([semSubida.veredito, semSubida.desde, semSubida.novoContrato!.teto], ["espera", null, 306]);
// Limite geral por concelho (sem acentos nem maiúsculas) e tipologia.
assert.equal(novo({ antigos: ["2019-01-01"], concelho: "VISEU" })!.teto, 450);
assert.equal(novo({ antigos: ["2019-01-01"], concelho: "Sátão", typology: "T3" })!.teto, 425);
assert.equal(novo({ antigos: ["2019-01-01"], concelho: "Viseu", typology: "T7" })!.teto, 775);
assert.equal(novo({ antigos: ["2019-01-01"], concelho: "Viseu", typology: "T?" })!.teto, pelaUltima);

const cara = casa("9", { renda: 900, inicio: "2024-01-01" });
const nc = linhaDe(snap([cara]), "c9").novoContrato!;
assert.equal(nc.possivel, 900, "nunca abaixo da renda de hoje");
assert.equal(nc.mesesVaziosQueCompensam, 0);
assert.equal(diferencaPossivel(decisoesDeRenda(snap([cara])).linhas), 0);
const barata = decisoesDeRenda(snap([casa("9", { inicio: "2024-01-01" })])).linhas;
const nova = barata[0]!.nova!;
assert.equal(barata[0]!.novoContrato!.mesesVaziosQueCompensam, Math.floor(12 * (700 - nova) / 700 * 10) / 10);
assert.equal(c(diferencaPossivel(barata)), 70000 - c(nova));
assert.equal(barata[0]!.novoContrato!.areaGrande, false);
assert.equal(novo({ area: 151 })!.areaGrande, true);
assert.equal(novo({ area: null }), null);
assert.equal(novo({ typology: "Loja" }), null);

// Pelo snapshot inteiro: com recibos só desde 2025, o coeficiente de 2025 não se recupera.
{
  const contrato = { id: "s1", property_id: "p1", tenant_name: "ANA", start_date: "2016-01-01", end_date: null, rent: 500, status: "ativo" };
  const raw = { properties: [{ id: "p1", name: "Casa", status: "arrendado", typology: "T2" }], contracts: [contrato],
    payments: [], paymentsRecentes: [], receiptsRecentes: [], receiptsThisMonth: [], landlords: [], owners: [], expenses: [],
    benchmarks: [], rentUpdates: [], coefficients: [...COEFICIENTES_OFICIAIS], insightState: [], orphanReceipts: 0, historicoCarregado: true };
  const anos = (recibosDesde: Record<string, string>) => buildSnapshot({ ...raw, recibosDesde } as unknown as RawData,
    new Date("2026-12-30T12:00:00Z")).ativos[0].rendaAtualizavel?.coeficientes.map((x) => x.year);
  assert.deepEqual(anos({ s1: "2016-01-01" }), [2025, 2026, 2027]);
  assert.deepEqual(anos({ s1: "2025-01-01" }), [2026, 2027]);
}

console.log("decidir.check.ts: OK (vereditos, identidade ao cêntimo, caducidade, contrato novo)");
