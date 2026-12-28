import assert from "node:assert/strict";
import { aimiExposure, anexoFRows, computeLandlordFiscalYear, reducedRateEligibility } from "../irs";
import type { Contract, Expense } from "../types";
import type { AnoDoSenhorio } from "./ano";
import { contratosSemPrazo } from "./contagens";
import {
  art72DaFamilia, contratosPorEsclarecer, despesasEmFalta, despesasPorConhecer, despesasPorLancar,
  poupancaDoEnglobamento, rendasPorAtribuir, totalDaFamilia,
} from "./poupanca";

const contrato = (id: string, o: Partial<Contract> = {}): Contract => ({
  id, property_id: id, tenant_name: "Inquilino", tenant_nif: null, pf_contract_no: null,
  start_date: "2010-01-01", end_date: null, rent: 800, due_day: 1, status: "ativo",
  notes: null, term_kind: "desconhecido", ...o,
});

function anoSintetico(contratos: Contract[], id = "s1", quota = 100, typology = "T2"): AnoDoSenhorio {
  const hoje = "2026-11-13";
  const owners = contratos.map((c) => ({ landlord_id: id, property_id: c.property_id, quota }));
  const props = new Map(contratos.map((c) => [c.property_id, {
    id: c.property_id, typology, matriz_article: null, vpt: 0, status: "arrendado" as const,
  }]));
  const recibos = contratos.map((c) => ({
    contract_id: c.id, property_id: c.property_id, amount: c.rent, withholding: 0,
    issue_date: "2026-01-01",
  }));
  const elegiveisArt72 = contratos.flatMap((c) => {
    const r = reducedRateEligibility(c, typology, quota, hoje);
    return r.eligibleRate !== null && (r.annualSavings ?? 0) > 0 ? [{
      contract: c, propertyName: c.property_id, rate: r.eligibleRate,
      savings: r.annualSavings!, anos: r.durationYears!,
    }] : [];
  });
  return {
    landlord: { id, name: id }, fy: computeLandlordFiscalYear(id, 2026, owners, recibos, []),
    anexoF: anexoFRows(id, 2026, owners, contratos, props, recibos, [], hoje),
    aimi: aimiExposure(id, owners, props), elegiveisArt72,
    despesasAnoAnterior: 0, rendasSemData: 0,
  };
}

const despesa = (o: Partial<Expense> = {}): Expense => ({
  id: "d1", property_id: "p1", landlord_id: "s1", expense_date: "2025-12-31",
  category: "imi", amount: 90, description: null, origem: "registada", ...o,
});

// C. Só recorrentes registadas no ano anterior e ausentes no ano pedido, por fração/categoria.
{
  const despesas = [despesa(), despesa({ amount: 10 }),
    despesa({ property_id: "p2", category: "condominio", amount: 500 }),
    despesa({ property_id: "p3", category: "seguro", amount: 200 }),
    despesa({ category: "obras", amount: 9000 }), despesa({ property_id: null }),
    despesa({ property_id: "fora" }), despesa({ property_id: "espelhada", origem: "espelhada" }),
    despesa({ property_id: "estimada", origem: "estimada" }),
    despesa({ expense_date: "2024-12-31", property_id: "antiga" }),
    despesa({ expense_date: "2026-01-01", property_id: "so-2026" }),
    despesa({ expense_date: "2026-01-01", origem: "estimada" })];
  const ids = ["p1", "p2", "p3", "espelhada", "estimada", "antiga", "so-2026", "p1"];
  assert.deepEqual(despesasEmFalta(despesas, ids, 2026), [
    { propertyId: "p2", categoria: "condominio", ano: 2026, valorAnterior: 500 },
    { propertyId: "p3", categoria: "seguro", ano: 2026, valorAnterior: 200 },
    { propertyId: "p1", categoria: "imi", ano: 2026, valorAnterior: 100 },
  ]);
  assert.deepEqual(despesasEmFalta([...despesas, despesa({ expense_date: "2026-12-31" })], ["p1"], 2026), []);
  assert.deepEqual(despesasEmFalta([], ids, 2026), []);
  assert.deepEqual(despesasEmFalta(despesas, [], 2026), []);
}

// D. A família é a soma das declarações: cada um com o seu mínimo de zero e o seu imposto.
{
  const fy = (o: object) => ({
    ...anoSintetico([contrato("c1")]).fy, grossRent: 0, deductibleExpenses: 0, netIncome: 0,
    bestTax: 0, withholding: 0, toConfirmExpenses: 0, ...o,
  });
  const base = anoSintetico([contrato("c1")]);
  const anos: AnoDoSenhorio[] = [
    { ...base, rendasSemData: 40, despesasAnoAnterior: 0.1, fy: fy({ grossRent: 100, deductibleExpenses: 300, netIncome: 0, withholding: 0.1 }) },
    { ...base, rendasSemData: 2, despesasAnoAnterior: 0.2, fy: fy({ grossRent: 1000, netIncome: 1000, bestTax: 125, withholding: 0.2, toConfirmExpenses: 7 }) },
  ];
  assert.deepEqual(totalDaFamilia(anos), {
    rendas: 1100, dedutiveis: 300, liquido: 1000, imposto: 125, retencao: 0.3, aDocumentar: 7, despesasAnoAnterior: 0.3, semData: 42,
  });
  assert.equal(poupancaDoEnglobamento(fy({ autonomousTax: 0, englobedTax: 0, bestRegime: "englobamento" })), 0);
  assert.equal(poupancaDoEnglobamento(fy({ autonomousTax: 280, englobedTax: 125, bestRegime: "englobamento" })), 155);
  assert.equal(poupancaDoEnglobamento(fy({ autonomousTax: 280, englobedTax: 900, bestRegime: "autonoma" })), 0);
}

// E. Por conhecer: menos do que no ano anterior, no ano corrente ou a zero.
assert.equal(despesasPorConhecer(0, 100, 2025, 2026), true);
assert.equal(despesasPorConhecer(40, 100, 2026, 2026), true);
assert.equal(despesasPorConhecer(40, 100, 2025, 2026), false);
assert.equal(despesasPorConhecer(100, 100, 2026, 2026), false);
assert.equal(despesasPorConhecer(0, 0, 2026, 2026), false);

// F. Art. 72.º da família: um contrato com dois titulares é um contrato.
{
  const c = contrato("c1", { term_kind: "prazo_certo", expected_end_date: "2020-01-01" });
  const ana = anoSintetico([c], "Ana", 25);
  const bia = anoSintetico([c], "Bia", 75);
  const linhas = art72DaFamilia([ana, bia]);
  assert.equal(linhas.length, 1);
  assert.equal(linhas[0].savings, Math.round([ana, bia].flatMap((a) => a.elegiveisArt72).reduce((s, e) => s + e.savings, 0) * 100) / 100);
}

// G. Despesas por lançar na parte de cada senhorio; só registadas.
{
  const owners = [{ landlord_id: "s1", property_id: "p1", quota: 25 }, { landlord_id: "s2", property_id: "p1", quota: 75 }];
  const linhas = [despesa({ landlord_id: null, amount: 100 }), despesa({ origem: "estimada", category: "seguro" })];
  assert.equal(despesasPorLancar(linhas, owners, ["s1"], ["p1"], 2026)[0].valorAnterior, 25);
  assert.equal(despesasPorLancar(linhas, owners, ["s1", "s2"], ["p1"], 2026)[0].valorAnterior, 100);
  assert.equal(despesasPorLancar(linhas, owners, ["s1", "s2"], ["p1"], 2026).length, 1);
}

// H. A lista por esclarecer é a contagem das Tarefas, os mais antigos primeiro.
{
  const ativo = (id: string, typology: string, o: Partial<Contract> = {}) =>
    ({ property: { id, typology }, activeContract: contrato(id, o) });
  const snap = { hoje: "2026-11-13", correntes: [
    ativo("novo", "T2", { start_date: "2025-01-01" }), ativo("antigo", "T1"),
    ativo("sem-data", "T3", { start_date: null }), ativo("loja", "Loja"),
    ativo("com-prazo", "T2", { term_kind: "sem_termo" }), { property: { id: "vaga", typology: "T2" }, activeContract: null },
  ] } as unknown as Parameters<typeof contratosPorEsclarecer>[0];
  const lista = contratosPorEsclarecer(snap);
  assert.deepEqual(lista.map((l) => [l.property.id, l.anos]), [["antigo", 16], ["novo", 1], ["sem-data", null]]);
  const conta = contratosSemPrazo(snap);
  assert.equal(lista.length, conta.habitacao);
  assert.equal(lista.filter((l) => (l.anos ?? 0) >= 5).length, conta.longos);
}

{
  // I. Rendas que não entram na declaração de ninguém.
  const r = (property_id: string | null, amount: number) => ({ property_id, amount });
  const owners = [{ property_id: "meia", quota: 50 }, { property_id: "toda", quota: 60 }, { property_id: "toda", quota: 40 }];
  assert.deepEqual(rendasPorAtribuir([r("meia", 100), r("toda", 100), r("ninguem", 30), r(null, 5)], owners),
    { semTitular: 35, parteDeOutros: 50 });
}

console.log("poupanca.check.ts: OK (C a I)");
