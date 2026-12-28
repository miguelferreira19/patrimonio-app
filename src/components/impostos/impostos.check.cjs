const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { carregar } = require("../carregar.cjs");

const link = { default: ({ children, ...props }) => React.createElement("a", props, children) };
const irs = carregar("src/lib/irs.ts");

const fracao = (id) => ({ id, name: `Fração ${id}`, address: "", matriz_article: "1-U-1-A",
  typology: "T2", vpt: 1000, status: "arrendado" });
const contrato = (id, o = {}) => ({ id, property_id: id, tenant_name: "Inquilino", start_date: "2010-01-01",
  rent: 800, status: "ativo", term_kind: "desconhecido", expected_end_date: null, ...o });
const despesa = (o) => ({ id: `${o.property_id}${o.expense_date}`, landlord_id: null, category: "imi",
  origem: "registada", ...o });

const propriedades = ["p1", "p2"].map(fracao);
const owners = [{ landlord_id: "a", property_id: "p1", quota: 100 }, { landlord_id: "b", property_id: "p2", quota: 100 }];
const contratos = [contrato("p1", { term_kind: "prazo_certo", expected_end_date: "2030-01-01" }), contrato("p2")];
const recibos = [["p1", 40000], ["p2", 5000]].map(([id, amount]) =>
  ({ property_id: id, contract_id: id, amount, withholding: 100, issue_date: "2026-02-01" }));
const anteriores = [despesa({ property_id: "p1", expense_date: "2025-05-01", amount: 300 })];

function dados(despesas = anteriores) {
  const porId = new Map(propriedades.map((p) => [p.id, p]));
  const porSenhorio = [["a", "Pessoa A"], ["b", "Pessoa B"], ["c", "Pessoa Vazia"]].map(([id, name]) => {
    const elegiveisArt72 = id === "a" ? [{ contract: contratos[0], propertyName: "p1", rate: 0.05, savings: 2208, anos: 20 }] : [];
    return { landlord: { id, name }, elegiveisArt72, rendasSemData: 0,
      fy: irs.computeLandlordFiscalYear(id, 2026, owners, recibos, despesas),
      despesasAnoAnterior: irs.computeLandlordFiscalYear(id, 2025, owners, [], despesas).deductibleExpenses,
      anexoF: irs.anexoFRows(id, 2026, owners, contratos, porId, recibos, despesas, "2026-12-28"),
      aimi: irs.aimiExposure(id, owners, porId) };
  });
  return { ano: 2026, anos: [2026, 2025], senhorios: porSenhorio.map((s) => s.landlord), propriedades,
    owners,
    despesasDosDoisAnos: despesas, porSenhorio, porAtribuir: { semTitular: 0, parteDeOutros: 0 } };
}

async function ecra(senhorio, d = dados(), isAdmin = true) {
  const snap = { hoje: "2026-12-28", correntes: propriedades.map((property, i) =>
    ({ property, activeContract: contratos[i] })) };
  const pagina = carregar("src/components/impostos/ano.tsx", {
    "next/link": link,
    "@/lib/portfolio/financas-load": { carregarImpostos: async () => ({ dados: d, snap }) },
  }).default;
  return renderToStaticMarkup(await pagina({ params: Promise.resolve({ ano: "2026" }),
    searchParams: Promise.resolve({ senhorio }), isAdmin })).replace(/\s/g, " ");
}

const texto = (html) => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");

async function familia() {
  const d = dados();
  const html = await ecra(undefined, d);
  const t = texto(html);
  const soma = d.porSenhorio.reduce((s, p) => s + p.fy.bestTax, 0);
  const euros = (v) => texto(renderToStaticMarkup(React.createElement(
    carregar("src/components/kit/money.tsx").Money, { value: v }))).replace(/\s/g, " ");
  assert.ok(soma > 0);
  assert.ok(t.includes(`Imposto estimado${euros(soma)}`), "imposto é a soma de cada um");
  assert.ok(t.includes(`Rendas ilíquidas${euros(45000)}`));
  assert.ok(html.indexOf("Família") < html.indexOf("Depois do imposto"), "seletores antes dos números");
  assert.doesNotMatch(html, /api\/irs|Anexo F, quadro/);
  assert.match(html, /href="\/financas\?tab=impostos&amp;ano=2026&amp;senhorio=a"/);
  assert.doesNotMatch(t, /Pessoa Vazia(Fica|Igual)/);
  assert.doesNotMatch(t, /Prazo por registar/);
  assert.match(t, /Despesas dedutíveis de 2026 ainda por conhecer/);
  assert.match(t, /Em 2025 foram 300/);
  assert.match(t, /Vai descer quando as despesas chegarem/);
  assert.match(t, /1 contrato de habitação por esclarecer/);
  assert.match(t, /Ver a lista/);
  assert.match(t, /1 já leva 5 anos ou mais/);
  assert.equal([...html.match(/por esclarecer[\s\S]*?<\/details>/)[0].matchAll(/href="\/fracoes\//g)].length, 1);
  assert.match(html, /href="\/fracoes\/p2"/);
  assert.equal([...t.matchAll(/art\. 72\.º\)/g)].length, 1, "cada poupança uma vez");
  assert.match(await ecra("desconhecido"), />IRS 2026</);
  assert.doesNotMatch(await ecra("desconhecido"), /senhorio=desconhecido|api\/irs/);
}

async function umSenhorio() {
  const html = await ecra("a");
  assert.match(html, /IRS 2026 · Pessoa A/);
  assert.match(html, /href="\/api\/irs\?landlord=a&amp;year=2026"/);
  assert.match(html, /href="\/financas\?tab=impostos&amp;ano=2025&amp;senhorio=a"/);
  assert.doesNotMatch(await ecra("a", dados(), false), /api\/irs/, "só o admin exporta");
  const orfa = dados();
  orfa.porSenhorio[0].anexoF = orfa.porSenhorio[0].anexoF.map((r) => ({ ...r, grossRent: r.grossRent - 500 }));
  assert.match(texto(await ecra("a", orfa)), /Faltam aqui 500,00 € de rendas/);
  assert.doesNotMatch(texto(html), /Faltam aqui/);
  assert.match(html, /Anexo F, quadro/);
  assert.match(html, /md:hidden/);
  assert.match(html, /hidden md:block/);
  assert.doesNotMatch(texto(html), /por esclarecer/);
}

async function porAtribuir() {
  const d = { ...dados(), porAtribuir: { semTitular: 700, parteDeOutros: 250 } };
  const t = texto(await ecra(undefined, d));
  assert.match(t, /700.*Rendas sem senhorio, fora destas contas|Rendas sem senhorio, fora destas contas.*700/);
  assert.match(t, /nenhum senhorio da app, fora desta conta: 250/);
  assert.doesNotMatch(texto(await ecra("a", d)), /Rendas sem senhorio|nenhum senhorio da app/);
  assert.doesNotMatch(texto(await ecra()), /Rendas sem senhorio|nenhum senhorio da app/);
}

async function semDataDeEmissao() {
  const d = dados();
  d.porSenhorio = d.porSenhorio.map((s, i) => ({ ...s, rendasSemData: [900, 100, 0][i] }));
  const t = texto(await ecra(undefined, d)).replace(/\s/g, "");
  assert.match(t, /1000€Rendasde2026foradestascontas|Rendasde2026foradestascontas1000€/);
  assert.match(t, /Aindafaltamdespesaserendas/);
  assert.doesNotMatch(t, /Vaidescer/);
  assert.match(texto(await ecra("a", d)), /900.*fora destas contas|fora destas contas.*900/);
  assert.doesNotMatch(texto(await ecra("c", d)), /fora destas contas/);
}

async function semNada() {
  const vazio = { ...dados(), porAtribuir: { semTitular: 700, parteDeOutros: 0 } };
  vazio.porSenhorio = vazio.porSenhorio.map((s) => ({ ...s, fy: { ...s.fy, grossRent: 0 } }));
  assert.match(texto(await ecra(undefined, vazio)), /Sem rendas nestas contas em 2026.*sem senhorio.*700/);
  const igual = [despesa({ property_id: "p2", expense_date: "2025-05-01", amount: 300 }),
    despesa({ property_id: "p2", expense_date: "2026-05-01", amount: 300 })];
  const html = await ecra("b", dados(igual));
  assert.doesNotMatch(texto(html), /por conhecer|Vai descer|art\. 72\.º/);
  const vazia = texto(await ecra("c"));
  assert.match(vazia, /Sem rendas em nome deste senhorio em 2026/);
  assert.doesNotMatch(vazia, /Depois do imposto|(^|\D)0 €/);
}

async function leitura() {
  const filtros = [];
  const despesas = [despesa({ property_id: "p1", expense_date: "2024-01-01", amount: 10 }),
    despesa({ property_id: "p1", expense_date: "2023-01-01", amount: 20 })];
  const tabelas = { landlords: [{ id: "a", name: "Pessoa A" }], property_owners: owners,
    properties: propriedades, contracts: contratos, receipts: [], expenses: despesas };
  const from = (tabela) => {
    let linhas = tabelas[tabela];
    const q = { select: () => q, order: () => q, range: () => q, lte: () => q,
      is: () => { linhas = [{ property_id: "p1", contract_id: "p1", amount: 800, withholding: 0, issue_date: `${ano}-04-01` }]; return q; },
      eq: (coluna, valor) => { assert.deepEqual([tabela, coluna, valor], ["receipts", "cancelled", false]); return q; },
      gte: (coluna, valor) => { filtros.push([tabela, valor]); return q; },
      then: (ok, falha) => Promise.resolve({ data: linhas, error: null }).then(ok, falha) };
    return q;
  };
  const { carregarAno } = carregar("src/lib/portfolio/ano.ts", {
    "../supabase/server": { createClient: async () => ({ from }) },
  });
  const ano = new Date().getFullYear() - 1;
  despesas[0].expense_date = `${ano}-03-01`;
  despesas[1].expense_date = `${ano - 1}-03-01`;
  const d = await carregarAno(ano);
  assert.deepEqual(filtros.sort(), [["expenses", `${ano - 1}-01-01`], ["receipts", `${ano}-01-01`], ["receipts", `${ano}-01-01`]]);
  assert.equal(d.porSenhorio[0].fy.deductibleExpenses, 10);
  assert.equal(d.porSenhorio[0].despesasAnoAnterior, 20);
  assert.deepEqual([d.porSenhorio[0].rendasSemData, d.porSenhorio[0].fy.grossRent], [800, 0]);
}

async function limites() {
  // Despesas acima das rendas de um senhorio: o líquido dele é zero e a cascata explica.
  const acima = [despesa({ property_id: "p2", expense_date: "2026-05-01", amount: 9000, category: "condominio" })];
  assert.match(texto(await ecra(undefined, dados(acima))), /mais despesas do que rendas conta como zero/);
  assert.doesNotMatch(texto(await ecra(undefined)), /conta como zero/);
  assert.match(texto(await ecra(undefined)), /Os seguros não descontam no IRS/);
  // Empate (imposto zero nos dois regimes): o mesmo dito na lista e no resumo.
  const empate = texto(await ecra("b", dados(acima)));
  assert.match(empate, /Igual nos dois regimes/);
  assert.doesNotMatch(empate, /Englobar custaria/);
  // O que um papel limitado pode receber: tabelas vazias pela base, sem erro.
  const vazios = dados([]);
  vazios.owners = [];
  vazios.porSenhorio = vazios.porSenhorio.map((s) => ({ ...s, anexoF: [], elegiveisArt72: [] }));
  assert.match(await ecra("a", vazios), /Sem rendas declaradas/);
  assert.match(await ecra(undefined, vazios), />IRS 2026</);
  assert.match(await ecra(undefined, { ...vazios, senhorios: [], porSenhorio: [] }), /Ainda não há senhorios/);
}

(async () => {
  await limites();
  await leitura();
  await familia();
  await umSenhorio();
  await porAtribuir();
  await semDataDeEmissao();
  await semNada();
  console.log("OK: Impostos, família e senhorio (dados sintéticos).");
})().catch((erro) => { console.error(erro); process.exitCode = 1; });
