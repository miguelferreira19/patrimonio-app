// Self-check de conselhos.ts. Corre com `npm run check`.
import assert from "node:assert/strict";
import { buildSnapshot, type Snapshot } from "./snapshot";
import { LIMIAR_CONSELHO_EUR, construirConselhos } from "./conselhos";
import type { EntradaConselhos } from "./conselhos";
import { dependencia } from "./dependencia";
import type { CapacidadeDeInvestimento, MesProjetado, ResumoDaProjecao } from "./futuro";
import type { RawData } from "./load";
import type { Contract, MarketBenchmark, Payment, Property } from "../types";

const TODAY = new Date(2026, 6, 20);

function prop(over: Partial<Property> & { id: string }): Property {
  return {
    name: "Fração", address: null, postal_code: null, municipality: null, parish: null,
    dicofre: null, typology: "T2", area_m2: null, vpt: 50_000, vpt_year: 2020,
    matriz_article: null, status: "arrendado", notes: null, ...over,
  };
}
function contr(over: Partial<Contract> & { id: string; property_id: string }): Contract {
  return {
    tenant_name: "Inquilino", tenant_nif: null, pf_contract_no: null,
    start_date: "2015-01-01", end_date: null, rent: 400, due_day: 1, status: "ativo",
    notes: null, ...over,
  };
}
function pays(id: string, de: string, ate: string, v: number): Payment[] {
  const out: Payment[] = [];
  let m = de;
  while (m <= ate) {
    out.push({ id: `${id}${m}`, contract_id: id, ref_month: m, amount: v,
      received_date: m, method: "transferencia", source: "recibo", notes: null });
    const y = +m.slice(0, 4), mm = +m.slice(5, 7);
    m = mm === 12 ? `${y + 1}-01-01` : `${y}-${String(mm + 1).padStart(2, "0")}-01`;
  }
  return out;
}
function bench(over: Partial<MarketBenchmark> & { id: string; dicofre: string }): MarketBenchmark {
  return {
    parish_name: null, municipality: null, period: "2025", rent_median_m2: null,
    sale_median_m2: null, level: "concelho", source: "INE", ...over,
  };
}

/** Uma carteira base "morna": três frações arrendadas em dia, sem área preenchida, sem
 *  contrato a terminar em breve. Serve às secções que testam UM gerador de cada vez sem
 *  os outros a meterem ruído na lista. */
function rawBase(): RawData {
  const contracts = [
    contr({ id: "c1", property_id: "p1", rent: 400 }),
    contr({ id: "c2", property_id: "p2", rent: 300 }),
    contr({ id: "c3", property_id: "p3", rent: 350 }),
  ];
  const payments = [
    ...pays("c1", "2024-01-01", "2026-06-01", 400),
    ...pays("c2", "2024-01-01", "2026-06-01", 300),
    ...pays("c3", "2024-01-01", "2026-06-01", 350),
  ];
  return {
    properties: [prop({ id: "p1" }), prop({ id: "p2" }), prop({ id: "p3" })],
    contracts,
    owners: [
      { property_id: "p1", landlord_id: "L1", quota: 100 },
      { property_id: "p2", landlord_id: "L1", quota: 100 },
      { property_id: "p3", landlord_id: "L1", quota: 100 },
    ],
    landlords: [{ id: "L1", name: "António", nif: null, notes: null }],
    benchmarks: [],
    payments,
    expenses: [],
    rentUpdates: [],
    coefficients: [],
    receiptsRecentes: payments,
    paymentsRecentes: payments,
    historicoCarregado: true,
    receiptsThisMonth: [],
    orphanReceipts: 0,
    insightState: [],
  };
}

/** Uma `CapacidadeDeInvestimento`/`ResumoDaProjecao`/`MesProjetado[]` neutras, para as
 *  secções que não testam a projeção em si (evita repetir `projetar()` em todo o lado). */
function projecaoNeutra(): MesProjetado[] {
  return [{ mes: "2026-08-01", contratado: 1000, esperado: 900, p10: 800, p90: 950, contratosAtivos: 3 }];
}
function capacidadeNeutra(): CapacidadeDeInvestimento {
  return { receita24m: 0, despesas24m: null, liquido24m: null, despesasConhecidas: false, despesasEspelhadas: false };
}
function resumoNeutro(): ResumoDaProjecao {
  return { total: 0, totalP10: 0, totalP90: 0, mediaMensal: 0, quedaContratada: 0 };
}
/** A renda de cada contrato posta à mão: o teste não depende dos coeficientes nem do relógio.
 *  Sem subida indicada, o contrato não tem carta nenhuma. */
function comSubidas(snap: Snapshot, subidas: Record<string, { nova: number; eligible: boolean }>): Snapshot {
  return {
    ...snap,
    correntes: snap.correntes.map((a) => {
      const s = subidas[a.activeContract?.id ?? ""];
      const rendaAtualizavel = s ? {
        eligible: s.eligible, podeEnviarCarta: true, suggestedRent: s.nova,
        eligibleSince: "2026-09-01", effectiveFrom: "2026-09-01", baseDate: "2024-01-01",
      } : null;
      return { ...a, rendaAtualizavel: rendaAtualizavel as typeof a.rendaAtualizavel };
    }),
  };
}

function entradaBase(overrides: Partial<EntradaConselhos> = {}): EntradaConselhos {
  return {
    snap: comSubidas(buildSnapshot(rawBase(), TODAY), {}),
    projecao: projecaoNeutra(),
    capacidade: capacidadeNeutra(),
    resumo: resumoNeutro(),
    hoje: TODAY,
    ...overrides,
  };
}

/** Uma fração por inquilino, com a renda indicada. */
function snapDe(inquilinos: Array<{ rent: number; tenant_name?: string; tenant_nif?: string }>): Snapshot {
  const ids = inquilinos.map((_, i) => `q${i}`);
  return buildSnapshot({
    ...rawBase(),
    properties: ids.map((id) => prop({ id })),
    contracts: inquilinos.map((t, i) => contr({ id: `k${i}`, property_id: ids[i], tenant_name: `Pessoa ${i}`, ...t })),
    owners: ids.map((id) => ({ property_id: id, landlord_id: "L1", quota: 100 })),
    payments: [], receiptsRecentes: [], paymentsRecentes: [],
  }, TODAY);
}
const daConcentracao = (snap: Snapshot) =>
  construirConselhos(entradaBase({ snap })).find((c) => c.kind === "concentracao_inquilino");
const nove = Array.from({ length: 9 }, () => ({ rent: 100 }));

// A — a mesma conta do ecrã Concentração: renda contratada, acima de 10% num inquilino.
{
  assert.equal(daConcentracao(snapDe([...nove, { rent: 100 }])), undefined, "10% certos não passam o limite");

  const snap = snapDe([...nove, { rent: 200, tenant_name: "Grande Lda", tenant_nif: "123456789" }]);
  const item = daConcentracao(snap)!;
  const topo = dependencia(snap).inquilino[0];
  assert.equal(item.subject, topo.chave);
  assert.equal(item.euros, topo.renda * 12);
  assert.equal(item.euros, 2400);
  assert.equal(item.porque, "Pesa 18% da renda contratada.");
  assert.equal(item.confianca, "medido", "agrupado por NIF");
  assert.doesNotMatch(item.conta!, /homónimos/);
}

// A2 — sem NIF o grupo é pelo nome: estimado, e a conta avisa dos homónimos.
{
  const item = daConcentracao(snapDe([...nove, { rent: 200, tenant_name: "Familia Silva" }]))!;
  assert.equal(item.confianca, "estimado");
  assert.match(item.conta!, /× 12.*homónimos/);
  assert.equal(daConcentracao(snapDe([])), undefined, "sem rendas não há sugestão");
}

// B, C, D — os conselhos que ordenavam património ao lado de rendimento saíram (13/10/2026,
// PLANO_CLAREZA.md 3.5): "capacidade de investimento", "rever o yield" e "rever a venda".
// Uma carteira COM yields baixos e com capacidade material já não os gera.
{
  const raw: RawData = {
    ...rawBase(),
    properties: [
      prop({ id: "baixo", dicofre: "0101", area_m2: 100 }),
      prop({ id: "alto", dicofre: "0101", area_m2: 100 }),
    ],
    contracts: [
      contr({ id: "cb", property_id: "baixo", rent: 500 }),
      contr({ id: "ca", property_id: "alto", rent: 1500 }),
    ],
    benchmarks: [bench({ id: "b1", dicofre: "0101", sale_median_m2: 2000 })],
    payments: [...pays("cb", "2024-01-01", "2026-06-01", 500), ...pays("ca", "2024-01-01", "2026-06-01", 1500)],
    receiptsRecentes: [],
    paymentsRecentes: [],
  };
  const snap = buildSnapshot(raw, TODAY);
  const capacidade: CapacidadeDeInvestimento = {
    receita24m: 50_000, despesas24m: 10_000, liquido24m: 40_000, despesasConhecidas: true, despesasEspelhadas: false,
  };
  const conselhos = construirConselhos(entradaBase({ snap, capacidade, projecao: projecaoNeutra() }));
  for (const kind of ["capacidade_investir", "yield_baixo", "candidato_venda"]) {
    assert.ok(!conselhos.some((c) => c.kind === kind), `${kind} já não é um conselho`);
  }
}

// E — a subida conta as MESMAS cartas dos outros ecrãs (rendasBaratas().cartas): as que já
// podem sair e as que fazem 12 meses em breve. Abaixo do limiar não aparece.
{
  const base = buildSnapshot(rawBase(), TODAY);
  const pequena = construirConselhos(entradaBase({ snap: comSubidas(base, { c1: { nova: 408, eligible: true } }) }));
  assert.ok(8 * 12 < LIMIAR_CONSELHO_EUR, "o fixture tem de estar abaixo do limiar");
  assert.ok(!pequena.some((c) => c.kind === "renda_parada"), "96 EUR por ano não aparece");

  const duas = construirConselhos(entradaBase({ snap: comSubidas(base, {
    c1: { nova: 420, eligible: true }, c2: { nova: 310, eligible: false },
  }) })).find((c) => c.kind === "renda_parada")!;
  assert.equal(duas.titulo, "Subir 2 rendas até ao máximo legal");
  assert.equal(duas.euros, (20 + 10) * 12, "soma também a que só faz 12 meses em breve");
  assert.equal(duas.unidade, "por_ano");
  assert.equal(duas.acoes[0].href, "/financas?tab=baratas");

  const uma = construirConselhos(entradaBase({ snap: comSubidas(base, { c1: { nova: 430, eligible: true } }) }));
  assert.equal(uma.find((c) => c.kind === "renda_parada")!.titulo, "Subir 1 renda até ao máximo legal");
}

// F — a lista devolvida está ordenada por euros decrescente, e nenhuma ligação é antiga.
{
  const base = buildSnapshot(rawBase(), TODAY);
  const snap = comSubidas(base, { c1: { nova: 500, eligible: true } });
  const entrada = entradaBase({
    snap: { ...snap, contratosATerminar: [{ contract: contr({ id: "c9", property_id: "p1", end_date: "2026-09-30" }), property: snap.correntes[0].property }] as Snapshot["contratosATerminar"] },
    resumo: { total: 0, totalP10: 0, totalP90: 0, mediaMensal: 0, quedaContratada: 500 },
  });
  const conselhos = construirConselhos(entrada);
  assert.deepEqual(Object.fromEntries(conselhos.map((c) => [c.kind, c.acoes[0].href])), {
    concentracao_inquilino: "/financas?tab=concentracao",
    renda_parada: "/financas?tab=baratas",
    fim_de_contrato: "/contratos",
    renda_a_expirar: "/contratos",
  });
  assert.doesNotMatch(conselhos.find((c) => c.kind === "fim_de_contrato")!.porque, /2026-09-30/, "data por extenso");
  const euros = conselhos.map((c) => c.euros);
  assert.deepEqual(euros, euros.slice().sort((a, b) => b - a), "ordenado por euros decrescente");
}

// G — todo o conselho tem conta, porque, titulo e pelo menos uma ação (mesma regra F do
// insights.check.ts: um item sem ação e informação, nao pertence a uma lista de decisões).
{
  const entrada = entradaBase();
  const conselhos = construirConselhos(entrada);
  assert.ok(conselhos.length > 0, "ha pelo menos um conselho para verificar");
  for (const c of conselhos) {
    assert.ok(c.conta && c.conta.length > 0, `${c.kind} tem conta`);
    assert.ok(c.porque.length > 0, `${c.kind} explica o porque`);
    assert.ok(c.titulo.length > 0, `${c.kind} tem titulo`);
    assert.ok(c.acoes.length > 0, `${c.kind} tem pelo menos uma acao`);
    assert.ok(["agora", "ano", "estrutural"].includes(c.horizonte), `${c.kind} tem horizonte valido`);
  }
}

console.log("conselhos.check.ts: OK (A, A2, BCD, E, F, G)");
