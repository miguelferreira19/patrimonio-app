// Self-check de imoveis.ts. Corre com `npm run check`.
import assert from "node:assert/strict";
import { casasVazias, filtrarPredios, piorEstado, resumirPredios, vagaDaFracao } from "./imoveis";
import type { MonthCellStatus } from "../monthcell";
import type { Snapshot } from "./snapshot";

// A. Pior estado do mês: uma fração em falta faz o mês do prédio em falta.
assert.equal(piorEstado(["pago", "pago", "falta"]), "falta");
assert.equal(piorEstado(["pago", "fora"]), "pago", "sem contrato não esconde um mês pago");
assert.equal(piorEstado(["fora", "fora"]), "fora");
assert.equal(piorEstado([]), "fora");

// B. Agregados por prédio a partir de um snapshot mínimo.
const cel = (...s: MonthCellStatus[]) => s.map((status, i) => ({ month: `2026-0${i + 1}-01`, status, paid: 0, expected: 0 }));
const ativo = (id: string, matriz: string, o: { contrato?: string; renda?: number; faixa?: MonthCellStatus[]; corrente?: boolean; senhorio?: string; atualizavel?: boolean; valor?: number; desvio?: number; tipologia?: string; estado?: string } = {}) => ({
  property: { id, name: id, matriz_article: matriz, address: "Rua das Flores Nº: 1", parish: null, municipality: null, typology: o.tipologia ?? (o.valor ? "T2" : null), area_m2: 50, vpt: null, status: o.estado ?? "arrendado" },
  mercado: { estimatedValue: o.valor ?? null, deviation: o.desvio ?? null, benchmarkRentM2: 8 },
  contracts: [], vazios: [],
  activeContract: o.contrato ? { id: o.contrato, rent: o.renda ?? 0 } : null,
  corrente: o.corrente ?? true,
  faixa: cel(...(o.faixa ?? ["pago", "pago", "pago", "pago", "pago", "pago"])),
  titulares: [{ landlord: { id: o.senhorio ?? "L1" }, quota: 100 }],
  rendaAtualizavel: o.atualizavel ? { eligible: true, podeEnviarCarta: true, suggestedRent: (o.renda ?? 0) + 10 } : null,
});
const snap = {
  ativos: [
    ativo("a", "1-U-10-A", { contrato: "ca", renda: 400, faixa: ["pago", "pago", "pago", "pago", "pago", "falta"], valor: 100000, desvio: -0.3 }),
    ativo("b", "1-U-10-B", { contrato: "cb", renda: 300 }),
    ativo("c", "1-U-10-C", { estado: "vago" }),
    ativo("c2", "1-U-10-D"), // sem contrato, mas o Portal diz arrendada
    ativo("d", "1-U-20", { contrato: "cd", renda: 500, senhorio: "L2", atualizavel: true, valor: 60000 }),
    ativo("e", "1-U-30", { contrato: "ce", renda: 200 }),
    ativo("t", "1-R-5", { corrente: false }),
  ],
  fontes: [{ landlord: { id: "AVO" }, parada: true }],
  fonteDoContrato: { ce: "AVO" },
  arrears: { rows: [{ propertyId: "a", debt: 800, severity: "atraso" }, { propertyId: "d", debt: 50, severity: "ritmo_proprio" }] },
} as unknown as Pick<Snapshot, "ativos" | "fontes" | "fonteDoContrato" | "arrears">;

const predios = resumirPredios(snap);
const p10 = predios.find((p) => p.chave === "1-U-10")!;
assert.equal(p10.fracoes.length, 4);
assert.equal(p10.arrendadas, 3, "ocupada sem contrato conta como arrendada");
assert.equal(p10.vagas, 1);
assert.equal(p10.renda, 700);
assert.equal(p10.divida, 800);
assert.equal(p10.estado, "atraso", "dívida vence vaga");
assert.equal(p10.meses.length, 6);
assert.equal(p10.meses[4], "falta", "o último mês fechado em falta (a fração A)");
assert.equal(p10.meses[5], "curso", "o último quadrado é sempre o mês em curso");
const p20 = predios.find((p) => p.chave === "1-U-20")!;
assert.equal(p20.divida, 0, "ritmo próprio não conta como atraso (mesma regra da tarefa Cobrar)");
assert.equal(p20.estado, "em_dia");
assert.equal(predios.find((p) => p.chave === "1-U-30")!.estado, "parado");
assert.equal(predios.find((p) => p.tipo === "terrenos")!.estado, "terreno");

const [ocupado] = resumirPredios({ ...snap, ativos: [ativo("z", "1-U-90")] as unknown as Snapshot["ativos"] });
assert.equal(ocupado.estado, "sem_contrato", "arrendada sem contrato na app: não se diz que está em dia");
assert.equal(ocupado.vagas, 0);

// C. Filtros e ordem.
assert.deepEqual(filtrarPredios(predios, { filtro: "atraso" }).map((p) => p.chave), ["1-U-10"]);
assert.deepEqual(filtrarPredios(predios, { filtro: "vagas" }).map((p) => p.chave), ["1-U-10"]);
assert.deepEqual(filtrarPredios(predios, { filtro: "atualizavel" }).map((p) => p.chave), ["1-U-20"]);
assert.deepEqual(filtrarPredios(predios, { senhorio: "L2" }).map((p) => p.chave), ["1-U-20"]);
const porEstado = filtrarPredios(predios, {}).map((p) => p.estado);
assert.deepEqual(porEstado, ["atraso", "parado", "em_dia", "terreno"], "atraso primeiro, terrenos no fim");
assert.equal(filtrarPredios(predios, { ordem: "renda" })[0].chave, "1-U-10");
assert.deepEqual(filtrarPredios(predios, { filtro: "baratas" }).map((p) => p.chave), ["1-U-10"]);
{
  const p30 = predios.find((p) => p.chave === "1-U-30")!;
  const chaves = filtrarPredios([p20, p30, { ...p30, chave: "vaga", vagas: 1 }, { ...p20, chave: "maior", valor: { ...p20.valor, valor: 90000 } }], {});
  assert.deepEqual(chaves.map((p) => p.chave), ["vaga", "1-U-30", "maior", "1-U-20"], "fonte parada não esconde a casa vaga; em dia, o de maior valor primeiro");
}
assert.deepEqual(filtrarPredios(predios, { filtro: "parados" }).map((p) => p.chave), ["1-U-30"]);
assert.equal(filtrarPredios([{ ...p10, recibosParados: true }], { filtro: "parados" }).length, 1, "atraso não esconde uma fonte parada");

// D. Valor, rendas baratas e as ordens novas (sem rendimento no fim).
assert.equal(p10.valor.valor, 100000);
assert.equal(p10.valor.semValor, 3);
assert.equal(p10.baratas, 1);
assert.equal(p20.baratas, 0);
assert.deepEqual(filtrarPredios(predios, { ordem: "valor" }).slice(0, 2).map((p) => p.chave), ["1-U-10", "1-U-20"]);
assert.deepEqual(filtrarPredios(predios, { ordem: "rendimento" }).slice(0, 2).map((p) => p.chave), ["1-U-20", "1-U-10"]);
assert.equal(filtrarPredios(predios, { ordem: "rendimento" }).at(-1)!.valor.rendimento, null);

// E. Casas vazias: só habitação corrente e não rústica; garagens só se contam.
const vazias = casasVazias([
  ativo("h", "1-U-40-A", { tipologia: "T2", estado: "vago" }),
  ativo("i", "1-U-40-B", { tipologia: "T1" }),
  ativo("g", "1-U-40-C", { tipologia: "garagem", estado: "vago" }),
  ativo("l", "1-U-40-F", { tipologia: "Loja", estado: "vago" }),
  ativo("j", "1-U-40-E", { tipologia: "arrecadação" }),
  ativo("r", "1-R-9", { tipologia: "T2", estado: "vago" }),
  ativo("o", "1-U-40-D", { tipologia: "T2", estado: "terreno", corrente: false }),
] as unknown as Snapshot["ativos"]);
assert.deepEqual(vazias.casas.map((c) => c.ativo.property.id), ["h"]);
assert.deepEqual(vazias.ocupadas.map((c) => c.ativo.property.id), ["i"], "arrendada segundo o Portal não é vaga");
assert.equal(vazias.anexos, 1);
assert.equal(vazias.outras, 1, "uma loja vazia não desaparece");
assert.equal(vazias.casas[0].podiaRender, 400, "sem contrato anterior: mediana × área");
assert.equal(vazias.casas[0].fonteDaRenda, "mercado");
const anterior = vagaDaFracao({ ...vazias.casas[0].ativo, contracts: [{ rent: 250 }], vazios: [{ gapStart: "2019-06-01", gapEnd: null }, { gapStart: "2026-03-01", gapEnd: null }] } as unknown as Snapshot["ativos"][number]);
assert.deepEqual([anterior.podiaRender, anterior.fonteDaRenda, anterior.desde], [250, "contrato", "2026-03-01"]);

console.log("imoveis.check.ts: OK (A a E)");
