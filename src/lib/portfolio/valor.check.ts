// Self-check de valor.ts, baratas.ts e dependencia.ts, com dados sintéticos.
import assert from "node:assert/strict";
import { marketView } from "../calc";
import type { MarketBenchmark, Property } from "../types";
import { rendasBaratas } from "./baratas";
import { dependencia } from "./dependencia";
import type { Ativo } from "./snapshot";
import { somarValores, valorDaFracao } from "./valor";

const bench = [{ dicofre: "9999", level: "concelho", name: "X", period: "2026T1", rent_median_m2: 7, sale_median_m2: 1500 }] as unknown as MarketBenchmark[];
function ativo(id: string, o: { typology?: string; area?: number | null; vpt?: number; renda?: number; matriz?: string; status?: string; quota?: number; inquilino?: string; subir?: number; breve?: string; concelho?: string }): Ativo {
  const property = { id, name: `Casa ${id}`, matriz_article: o.matriz ?? `1-U-${id}`, address: null, dicofre: "999901", municipality: o.concelho ?? "Xis",
    typology: o.typology ?? "T2", area_m2: o.area === undefined ? 100 : o.area, vpt: o.vpt ?? null, status: o.status ?? "arrendado" } as unknown as Property;
  const activeContract = o.renda ? { id: `c${id}`, rent: o.renda, tenant_name: o.inquilino ?? `Pessoa ${id}`, tenant_nif: null } : null;
  return { property, activeContract, corrente: true, titulares: [{ landlord: { id: "L", name: "Ana" }, quota: o.quota ?? 100 }],
    mercado: marketView(property, (activeContract ?? undefined) as never, bench),
    rendaAtualizavel: o.subir ? { eligible: true, suggestedRent: o.subir, effectiveFrom: "2027-01-20", baseDate: "2024-01-01" }
      : o.breve ? { eligible: false, podeEnviarCarta: o.breve < "2027-03", suggestedRent: 9999, eligibleSince: o.breve, effectiveFrom: o.breve, baseDate: "2026-02-01" } : null } as unknown as Ativo;
}

// A. Valor: habitação (e "T?") pelo mercado, o resto pelas Finanças, rústicos e vendidos fora.
assert.deepEqual(valorDaFracao(ativo("1", {})), { valor: 150000, fonte: "mercado" });
assert.equal(valorDaFracao(ativo("2", { typology: "T?" }))?.fonte, "mercado");
assert.deepEqual(valorDaFracao(ativo("3", { typology: "Garagem", vpt: 9000 })), { valor: 9000, fonte: "financas" });
assert.equal(valorDaFracao(ativo("4", { matriz: "1-R-4", vpt: 12 })), null);
assert.equal(valorDaFracao(ativo("5", { status: "vendido" })), null);
assert.equal(valorDaFracao(ativo("6", { quota: 10 }))?.valor, 15000, "uma quota pequena conta só a parte");
assert.equal(valorDaFracao(ativo("7", { quota: 90 }))?.valor, 150000, "uma quota por fechar conta por inteiro");
const total = somarValores([ativo("1", { renda: 500 }), ativo("3", { typology: "Garagem", vpt: 9000 }), ativo("8", { area: null })]);
assert.equal(total.valor, 159000);
assert.equal(total.semValor, 1);
assert.equal(total.rendimento, 6000 / 159000, "o rendimento é sobre o valor total: a garagem vazia conta");
assert.equal(total.rendimentoArrendadas, 0.04, "só das arrendadas");

// B. Baratas: 20% abaixo da mediana (700 €), ou menos de 2% do VPT; coeficiente à parte.
const b = rendasBaratas({ correntes: [ativo("1", { renda: 300, subir: 306 }), ativo("2", { renda: 600 }), ativo("3", { typology: "Loja", vpt: 100000, renda: 50 }), ativo("4", {})] });
assert.deepEqual(b.baratas.map((x) => x.id), ["1", "3"]);
assert.equal(Math.round(b.diferencaMes), 400, "a loja não entra na diferença de mercado");
assert.equal(b.subirAno, 72);
assert.equal(b.comparadas, 2);
const breve = rendasBaratas({ correntes: [ativo("1", { renda: 300, breve: "2027-02-01" }), ativo("2", { renda: 300, breve: "2027-06-01" })] });
assert.deepEqual(breve.breve.map((x) => x.contratoId), ["c1"], "só as que já podem levar carta");
const parada = rendasBaratas({ correntes: [ativo("1", { renda: 300, subir: 306 })], fonteDoContrato: { c1: "h" },
  fontes: [{ parada: true, landlord: { id: "h" }, horizonte: "2026-07-01" }] as never });
assert.equal(parada.subir[0].semRecibosDesde, "2026-08-01", "fonte parada: é preciso confirmar a renda");
assert.equal(b.subir[0].semRecibosDesde, null);
assert.deepEqual(breve.cartas.map((x) => [x.contratoId, x.enviarAte]), [["c1", "2026-12-23"]], "40 dias antes do dia 1");
assert.equal(b.cartas.length, 1);
assert.equal(b.cartas[0].enviarAte, null, "já pode subir: a carta sai já");
const deve = rendasBaratas({ correntes: [ativo("1", { renda: 300, subir: 306 })],
  arrears: { rows: [{ contractId: "c1", debt: 300, severity: "atencao" }] } as never });
assert.equal(deve.cartas[0].emAtraso, true, "quem deve fica assinalado");
assert.equal(b.cartas[0].emAtraso, false);
assert.equal(breve.subirAno, 0, "o que ainda não pode subir não entra no total");
// 100 €/mês por 90 000 € são 1,3% ao ano: a quota pequena não pode mudar a percentagem.
const quotaPequena = rendasBaratas({ correntes: [ativo("9", { typology: "Garagem", vpt: 90000, renda: 100, quota: 10 })] });
assert.equal(quotaPequena.baratas.length, 1, "renda por inteiro compara-se com o valor por inteiro");

// C. Dependência: renda contratada, por eixo, e a quota em falta à vista.
const d = dependencia({ correntes: [ativo("1", { renda: 300, inquilino: "Zé" }), ativo("2", { renda: 100, inquilino: "ZE", concelho: "XIS", quota: 50 }), ativo("4", {})] });
assert.equal(d.total, 400);
assert.equal(d.inquilino.length, 1, "o mesmo nome com e sem acento é o mesmo inquilino");
assert.equal(d.predio[0].quota, 0.75);
assert.equal(d.concelho.length, 1);
assert.deepEqual(d.titular.map((t) => t.renda), [350, 50]);
assert.equal(d.titular[1].nome, "Quota por registar");

console.log("valor.check.ts: OK (A valor, B baratas, C dependência)");
