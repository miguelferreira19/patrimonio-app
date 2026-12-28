const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { carregar, raiz } = require("../carregar.cjs");

const HOJE = new Date(2026, 11, 28);
const ANTIGA = /\/carteira\b|[?&](o|f)=/;
const { buildSnapshot } = carregar("src/lib/portfolio/snapshot.ts");

function recibos(id, de, ate, valor) {
  const out = [];
  for (let m = de; m <= ate;) {
    out.push({ id: `${id}${m}`, contract_id: id, ref_month: m, amount: valor, received_date: m,
      method: "transferencia", source: "recibo", notes: null });
    const ano = +m.slice(0, 4), mes = +m.slice(5, 7);
    m = mes === 12 ? `${ano + 1}-01-01` : `${ano}-${String(mes + 1).padStart(2, "0")}-01`;
  }
  return out;
}

/** Carteira sintética: uma casa, renda que desce em 2025 e um ano de início parcial. */
function carteira({ fim = null, despesas = [] } = {}) {
  const payments = [...recibos("c1", "2023-05-01", "2023-12-01", 500), ...recibos("c1", "2024-01-01", "2024-12-01", 500),
    ...recibos("c1", "2025-01-01", "2025-12-01", 400), ...recibos("c1", "2026-01-01", "2026-11-01", 400)];
  return {
    properties: [{ id: "p1", name: "Casa de ensaio", address: null, postal_code: null, municipality: null,
      parish: null, dicofre: null, typology: "T2", area_m2: null, vpt: 50000, vpt_year: 2020,
      matriz_article: null, status: "arrendado", notes: null }],
    contracts: [{ id: "c1", property_id: "p1", tenant_name: "Pessoa de ensaio", tenant_nif: null,
      pf_contract_no: null, start_date: "2023-05-01", end_date: fim, rent: 400, due_day: 1,
      status: "ativo", notes: null }],
    owners: [{ property_id: "p1", landlord_id: "L1", quota: 100 }],
    landlords: [{ id: "L1", name: "Titular de ensaio", nif: null, notes: null }],
    benchmarks: [], payments, expenses: despesas, rentUpdates: [], coefficients: [],
    receiptsRecentes: [], paymentsRecentes: payments, historicoCarregado: true,
    receiptsThisMonth: [], orphanReceipts: 0, insightState: [],
  };
}

async function abrir({ isAdmin = true, query = {}, raw = carteira(), semPrazo } = {}) {
  const vistos = {};
  const mocks = {
    "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    "next/link": { default: ({ children, ...p }) => React.createElement("a", p, children) },
    "@/lib/data": { getSession: async () => ({ isAdmin }) },
    "@/lib/portfolio": { buildSnapshot,
      getSnapshotComRaw: async () => ({ raw, today: HOJE, snap: buildSnapshot(raw, HOJE) }) },
    "@/components/charts": { ProjecaoChart: (p) => { vistos.grafico = p.data; return null; } },
    "@/components/gestao/operacional": { ScopeFilters: () => null,
      OwnerSelection: () => React.createElement("p", null, "escolher titular") },
  };
  if (semPrazo !== undefined) mocks["@/lib/portfolio/contagens"] = { contratosSemPrazo: () => ({ total: semPrazo }) };
  const pagina = carregar("src/components/rentabilidade/projecao.tsx", mocks).default;
  const no = await pagina({ searchParams: Promise.resolve(query) });
  // Os componentes são todos de servidor e síncronos: o markup sai direto.
  return { html: renderToStaticMarkup(no).replace(/\s/g, " "), vistos };
}

async function acesso() {
  await assert.rejects(() => abrir({ isAdmin: false }), /redirect:\/$/);
  assert.match((await abrir({ query: { ambito: "proprietario" } })).html, /escolher titular/);
}

async function ecra() {
  const { html, vistos } = await abrir({ semPrazo: 37 });
  assert.match(html, /<h2[^>]*>Projeção<\/h2>/);
  assert.match(html, /Receita esperada em 24 meses/);
  assert.match(html, /cerca de [\d\s]+€ por mês, antes de despesas e impostos/);
  assert.match(html, /Entre [^<]+ e [^<]+€/);
  assert.match(html, /37 contratos sem prazo registado contam como se continuassem/);
  assert.equal(vistos.grafico.length, 24);
  assert.match(html, /href="\/financas\?tab=concentracao"[\s\S]*de quem depende a renda/);
  assert.match(html, /por saber/);
  assert.doesNotMatch(html, /O que fica|Renda que acaba|De quem depende a renda|HHI|Ver o risco/);
  assert.doesNotMatch(html, /uppercase|tracking-\[0\.0|text-perda/);
  assert.doesNotMatch(html, ANTIGA);
  // Ano a ano: a descida de 2025 leva sinal; o ano corrente é "até agora" e o primeiro "parcial".
  assert.match(html, /-20%/);
  assert.match(html, /até agora/);
  assert.match(html, /parcial/);
  assert.match(html, /ilíquid/);
  assert.match(html, /não são movimentos do banco/);
  assert.match(html, /não é uma probabilidade do total/);
}

async function zeros() {
  assert.doesNotMatch((await abrir({ semPrazo: 0 })).html, /sem prazo registado/);
  assert.match((await abrir({ semPrazo: 1 })).html, /1 contrato sem prazo registado conta como se continuasse/);
  const comFim = (await abrir({ raw: carteira({ fim: "2027-06-30" }) })).html;
  assert.match(comFim, /Renda que acaba sem contrato novo/);
  assert.match(comFim, /href="\/contratos"/);
  assert.match(comFim, /\/ano/);
  assert.doesNotMatch(comFim, ANTIGA);
  const despesa = (id, mes) => ({ id, property_id: "p1", category: "imi", amount: 120,
    expense_date: `2026-${mes}-15`, origem: "registada" });
  const comDespesas = (await abrir({ raw: carteira({ despesas: [despesa("a", "01"), despesa("b", "05"), despesa("c", "09")] }) })).html;
  assert.match(comDespesas, /Despesas estimadas/);
  assert.match(comDespesas, /O que fica/);
  assert.doesNotMatch(comDespesas, /por saber/);
  const vazia = (await abrir({ raw: { ...carteira(), contracts: [], payments: [], paymentsRecentes: [] } })).html;
  assert.match(vazia, /Sem rendas para projetar/);
  assert.doesNotMatch(vazia, /€/);
}

async function quaseIgual() {
  const raw = carteira();
  raw.payments = [...recibos("c1", "2024-01-01", "2024-12-01", 500), ...recibos("c1", "2025-01-01", "2025-12-01", 500.1),
    ...recibos("c1", "2026-01-01", "2026-11-01", 500)];
  const { html } = await abrir({ raw });
  assert.match(html, /A renda, ano a ano/);
  assert.doesNotMatch(html, /[+-]0%|0,0%/);
}

/** A sugestão de concentração usa a renda contratada, como o ecrã para onde liga. */
async function concentracao() {
  const { dependencia } = carregar("src/lib/portfolio/dependencia.ts");
  const porNome = carteira();
  const topo = dependencia(buildSnapshot(porNome, HOJE)).inquilino[0];
  assert.equal(topo.renda * 12, 4800);
  const { html } = await abrir({ raw: porNome });
  assert.match(html, /4 800 <[\s\S]*Pesa 100% da renda contratada/);
  assert.match(html, /homónimos/);
  const porNif = carteira();
  porNif.contracts[0].tenant_nif = "123456789";
  assert.doesNotMatch((await abrir({ raw: porNif })).html, /homónimos/);
  const repartida = carteira();
  const ids = Array.from({ length: 10 }, (_, i) => `p${i}`);
  repartida.properties = ids.map((id) => ({ ...porNome.properties[0], id }));
  repartida.contracts = ids.map((id, i) => ({ ...porNome.contracts[0], id: `c${i}`, property_id: id, tenant_name: `Pessoa ${i}` }));
  assert.doesNotMatch((await abrir({ raw: repartida })).html, /Reduzir a exposição/);
}

async function ambito() {
  const { html } = await abrir({ raw: carteira({ fim: "2027-06-30" }), query: { ambito: "proprietario", senhorio: "L1" } });
  assert.match(html, /Receita esperada em 24 meses, /);
  assert.doesNotMatch(html, /Sugestões/);
}

function fontes() {
  for (const f of ["projecao.tsx", "projecao-listas.tsx"]) {
    const texto = fs.readFileSync(path.join(raiz, "src/components/rentabilidade", f), "utf8");
    assert.doesNotMatch(texto, /uppercase|tracking-\[0\.0|text-perda/, f);
    assert.doesNotMatch(texto, ANTIGA, f);
    assert(texto.split("\n").length <= 200, `${f} tem mais de 200 linhas`);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(raiz, "src/lib/portfolio/conselhos.ts"), "utf8"), ANTIGA);
  assert.doesNotMatch(fs.readFileSync(path.join(raiz, "src/components/charts.tsx"), "utf8"), /fontSize=\{1[01]\}|90% de confiança/);
}

(async () => {
  await acesso();
  await ecra();
  await zeros();
  await quaseIgual();
  await concentracao();
  await ambito();
  fontes();
  console.log("OK: Projeção no desenho novo (dados sintéticos).");
})().catch((erro) => { console.error(erro); process.exitCode = 1; });
