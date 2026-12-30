// Self-check de indicadores.ts, com dados sintéticos.
import assert from "node:assert/strict";
import { addMonthsKey, lastMonthsKeys } from "../format";
import type { Contract } from "../types";
import { ativo } from "./ativo-ensaio";
import { alavancas, emFalta, indicadores } from "./indicadores";
import { rentabilidade } from "./rentabilidade";
import type { Ativo } from "./snapshot";

const FIM = "2026-06-01";
const MESES = lastMonthsKeys(12, FIM);
const ANTES = lastMonthsKeys(12, addMonthsKey(FIM, -12));

const contrato = (id: string, o: Partial<Contract> = {}) =>
  ({ id: `c${id}`, rent: 500, start_date: "2020-01-01", end_date: null, status: "ativo",
    tenant_name: `Pessoa ${id}`, ...o }) as Contract;
/** A fração de ensaio, com os contratos que o snapshot lhe daria. */
function casa(id: string, o: Parameters<typeof ativo>[1], contratos?: Contract[]): Ativo {
  const a = ativo(id, o);
  const cs = contratos ?? (a.activeContract ? [contrato(id, { rent: o.renda })] : []);
  return { ...a, contracts: cs, activeContract: a.activeContract ? cs.at(-1)! : null, vazios: [] };
}
const pagos = (id: string, meses: string[], valor = 500) =>
  meses.map((ref_month) => ({ contract_id: `c${id}`, ref_month, amount: valor }));

function montar(correntes: Ativo[], rows: unknown[] = [], esperado: Record<string, number> = {}) {
  return { correntes, ativos: correntes, arrears: { rows }, expectedByContract: esperado,
    insightState: [], hoje: "2026-07-20" } as never;
}
function contas(correntes: Ativo[], fim: string, renda: number, custos = 0, id = "1") {
  return rentabilidade({
    ativos: correntes.map((a) => ({ property: a.property, contracts: a.contracts,
      valor: a.mercado.estimatedValue })),
    recibos: [{ property_id: id, ref_month: fim, amount: renda }],
    despesas: custos ? [{ property_id: id, category: "imi", expense_date: fim, amount: custos }] : [],
    fim,
  });
}
const por = (l: ReturnType<typeof indicadores>) => Object.fromEntries(l.map((i) => [i.id, i]));
const linha = (id: string, o: object = {}) =>
  ({ contractId: `c${id}`, stale: false, severity: "ok", cadence: null, streak: 0, debt: 0, ...o });

// Margem e custos somam 100%; a ordem é a do ecrã; o ano anterior entra.
const um = [casa("1", { renda: 500 })];
const r = por(indicadores({ atual: contas(um, FIM, 1000, 280), anterior: contas(um, ANTES[11], 800, 200),
  snap: montar(um, [linha("1")]), pagamentos: [...pagos("1", MESES), ...pagos("1", ANTES.slice(0, 6))] }));
assert.deepEqual(Object.keys(r), ["margem", "custos", "cobranca", "ocupacao", "bruto", "liquido", "mercado"]);
assert.equal(r.margem.valor! + r.custos.valor!, 1);
assert.equal(r.margem.anterior, 0.75);
assert.equal(r.margem.frase, "De cada 100 € de renda ficam 72 €");
assert.equal(r.custos.melhor, "desce");
assert.equal(r.cobranca.valor, 1);
assert.equal(r.cobranca.anterior, 0.5);
assert.equal(r.ocupacao.valor, 1);
assert.equal(r.bruto.certeza, "estimado");
assert.equal(r.bruto.anterior, null);
assert.equal(r.liquido.valor, 720 / 150_000);
assert.equal(r.mercado.valor, 500 / 700);
assert.equal(r.mercado.frase, "As rendas estão a 71% do mercado");

// Sem ano anterior.
const sem = indicadores({ atual: contas(um, FIM, 1000), anterior: null, snap: montar(um), pagamentos: [] });
assert(sem.every((i) => i.anterior === null));

// Carteira vazia: nada de divisões por zero.
const vazia = indicadores({ atual: contas([], FIM, 0), anterior: contas([], ANTES[11], 0),
  snap: montar([]), pagamentos: [] });
assert(vazia.every((i) => i.valor === null && i.anterior === null));
assert.deepEqual(alavancas(montar([])), []);
assert.deepEqual(emFalta(montar([])), ["A app não conhece empréstimos nem seguros de renda."]);

// O líquido não conta a renda de quem não tem valor.
const semValor = [casa("1", { renda: 500 }), casa("2", { typology: "Loja", renda: 500 })];
const rl = rentabilidade({ ativos: semValor.map((a) => ({ property: a.property, contracts: a.contracts, valor: a.mercado.estimatedValue })),
  recibos: ["1", "2"].map((id) => ({ property_id: id, ref_month: FIM, amount: 1000 })), despesas: [], fim: FIM });
assert.equal(por(indicadores({ atual: rl, anterior: null, snap: montar(semValor), pagamentos: [] })).liquido.valor, 1000 / 150_000);

// Cobrança: mês em falta, metades somadas, saída a meio; fora os parados e os de ritmo próprio
// (também o trimestral em dia, que tem severity "ok" mas cadência).
const casas = [casa("1", { renda: 500 }),
  casa("2", { renda: 500 }, [contrato("2", { status: "cessado", end_date: "2025-09-30" }), contrato("2b", { start_date: "2025-10-01" })]),
  casa("3", { renda: 500 }), casa("4", { renda: 500 }), casa("5", { renda: 500 }), casa("6", { renda: 500 })];
const cobranca = por(indicadores({ atual: contas(casas, FIM, 1000), anterior: null,
  snap: montar(casas, [linha("1"), linha("2b"), linha("3", { stale: true }),
    linha("4", { severity: "ritmo_proprio", cadence: 3 }), linha("5", { cadence: 3 }),
    linha("6", { cadence: 3, streak: 5, severity: "critico" })]),
  pagamentos: [...pagos("1", MESES.slice(1)), ...pagos("2", MESES.slice(0, 3)),
    ...pagos("2b", MESES.slice(3), 250), ...pagos("2b", MESES.slice(3), 250),
    ...pagos("4", MESES.slice(0, 4)), ...pagos("5", MESES.slice(0, 4)), ...pagos("6", MESES.slice(0, 4))] })).cobranca;
assert.equal(cobranca.frase, "27 de 36 meses de renda pagos");

// Ocupação: vagas contam; "outro" e arrendada sem contrato ficam fora.
const ocupar = [casa("1", { renda: 500 }), casa("2", {}), casa("3", { status: "outro" }), casa("4", { status: "arrendado" })];
ocupar[1].property.status = "vago";
const ocup = por(indicadores({ atual: contas(ocupar, FIM, 500), anterior: null, snap: montar(ocupar), pagamentos: [] })).ocupacao;
assert.equal(ocup.valor, 0.5);
assert.match(ocup.frase, /^12 de 24 meses com contrato, com lojas e garagens\. Fica fora 1 arrendada sem contrato na app$/);

// Alavancas: por valor, cada uma por si, sem zeros.
const vaga = casa("2", {}, [contrato("2", { rent: 100, status: "cessado", end_date: "2025-01-31" })]);
vaga.property.status = "vago";
const lev = alavancas(montar([casa("1", { renda: 500, subir: 510 }), vaga],
  [linha("1", { debt: 5000, severity: "atraso" })]));
assert.deepEqual(lev.map((a) => [a.id, a.valor, a.unidade, a.certeza]), [
  ["divida", 5000, "uma_vez", "medido"], ["vazias", 1200, "por_ano", "estimado"], ["subir", 120, "por_ano", "estimado"]]);
assert.deepEqual(lev.map((a) => a.href), ["/rendas", "/imoveis?f=vagas", "/financas?tab=baratas"]);
assert.deepEqual(alavancas(montar([casa("1", { renda: 500 })])), []);

// O que falta saber.
const falta = emFalta(montar([casa("1", { renda: 500, area: null }), casa("2", { renda: 500, typology: "T?" })]), ["Outra."]);
assert.deepEqual(falta, ["2 rendas sem prazo de contrato.",
  "1 casa arrendada sem área ou tipologia: não se compara com o mercado.", "Outra.",
  "A app não conhece empréstimos nem seguros de renda."]);
assert.equal(emFalta(montar([casa("1", { renda: 500, area: null }), casa("2", { renda: 500, area: null })]))[1],
  "2 casas arrendadas sem área ou tipologia: não se comparam com o mercado.");

console.log("indicadores.check.ts: OK (indicadores, alavancas, em falta)");
