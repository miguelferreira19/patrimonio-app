// SSR da página da fração sem contrato. Dados sintéticos; não abre sessão, rede nem ficheiros pessoais.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const raiz = process.cwd();
const original = Module._load;
let contexto;
const botao = (nome) => (props) => React.createElement("button", { "data-form": nome }, props.label || nome);
Module._load = function (nome, parent, main) {
  if (nome === "next/link") return ({ children, ...props }) => React.createElement("a", props, children);
  if (nome === "next/navigation") return {
    notFound: () => { throw new Error("404"); },
    redirect: (destino) => { throw new Error(`REDIRECT:${destino}`); },
  };
  if (nome === "@/lib/data") return { getSession: async () => contexto.sessao };
  if (nome === "@/lib/portfolio") return {
    getSnapshot: async () => contexto.snap,
    getSnapshotComRaw: async () => ({ snap: contexto.snap, raw: contexto.raw }),
  };
  if (nome === "@/lib/portfolio/load") return { fetchGeoOptions: async () => [] };
  if (nome === "@/components/forms") return Object.fromEntries([
    "ContractFormButton", "DeleteContractButton", "DeletePropertyButton", "EndContractButton",
    "ExpenseFormButton", "PropertyFormButton", "RentUpdateButton",
  ].map((n) => [n, botao(n)]));
  if (nome === "@/components/gestao/forms") return { QuotaEvidence: botao("QuotaEvidence") };
  if (nome === "@/components/documentos/carregar") return { Carregar: botao("Carregar") };
  if (nome === "@/components/documentos/lista") return {
    lerArquivo: async () => ({ erro: false, docs: contexto.docs }),
    ListaDocumentos: ({ docs, isAdmin }) => React.createElement("ul", { "data-docs": docs.length, "data-admin": String(isAdmin) }),
  };
  return original.call(this, nome.startsWith("@/") ? path.join(raiz, "src", nome.slice(2)) : nome, parent, main);
};
for (const extensao of [".ts", ".tsx"]) require.extensions[extensao] = (modulo, ficheiro) => {
  const resultado = ts.transpileModule(fs.readFileSync(ficheiro, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    fileName: ficheiro,
  });
  modulo._compile(resultado.outputText, ficheiro);
};

function cliente(tabelas, erroEm) {
  return { from(tabela) {
    const filtros = [];
    const q = {
      select() { return q; }, order() { return q; },
      eq(k, v) { filtros.push((r) => r[k] === v); return q; },
      range(de, ate) {
        if (tabela === erroEm) return Promise.resolve({ data: null, error: { message: "falha sintética" } });
        const dados = (tabelas[tabela] || []).filter((r) => filtros.every((f) => f(r)));
        return Promise.resolve({ data: dados.slice(de, ate + 1), error: null });
      },
    };
    return q;
  } };
}

const casa = (over = {}) => ({
  id: "v", name: "Casa Sintética", matriz_article: "123456-U-20-A", status: "vago", address: null,
  postal_code: null, municipality: null, parish: null, dicofre: null, typology: "T2", area_m2: 60,
  vpt: 50000, vpt_year: 2025, notes: null, ...over,
});
const contrato = (over = {}) => ({
  id: "c", property_id: "v", tenant_name: "MARIA SINTÉTICA DE TESTE", tenant_nif: null, pf_contract_no: null,
  start_date: "2024-01-01", end_date: "2026-05-31", rent: 400, due_day: 1, status: "terminado",
  notes: null, term_kind: "sem_termo", ...over,
});
const benchmarks = [{ level: "concelho", dicofre: "1823", period: "2025", rent_median_m2: 12, sale_median_m2: 2000 }];

function preparar({ admin = false, property = casa(), docs = [], receipts = [], erroEm, ...over } = {}) {
  const raw = {
    properties: [property], contracts: [], owners: [], landlords: [], benchmarks: [], expenses: [],
    rentUpdates: [], coefficients: [], payments: [], paymentsRecentes: [], receiptsRecentes: [],
    receiptsThisMonth: [], insightState: [], historicoCarregado: true, orphanReceipts: 0, ...over,
  };
  const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");
  const snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
  contexto = { raw, snap, docs, sessao: { supabase: cliente({ receipts }, erroEm), isAdmin: admin } };
}

async function pagina(id = "v", tab) {
  const Pagina = require(path.join(raiz, "src/app/(app)/fracoes/[id]/page.tsx")).default;
  return renderToStaticMarkup(await Pagina({ params: Promise.resolve({ id }), searchParams: Promise.resolve(tab ? { tab } : {}) }));
}
const vagas = (html) => (html.match(/\bvag[ao]s?\b/gi) || []).length;
const tem = (html, form) => html.includes(`data-form="${form}"`);

async function verificarVaga() {
  preparar({ contracts: [contrato()] });
  const html = await pagina();
  assert.equal(vagas(html), 1, "vaga uma só vez");
  assert.match(html, /<h1[^>]*>[^<]+<\/h1>/);
  assert.match(html, /Vaga desde jun 2026/);
  assert.match(html, /href="\/imoveis\/123456-U-20"/, "volta ao prédio");
  assert.match(html, /‹ Prédio/);
  assert.match(html, />Podia render<[\s\S]*>400[\s\S]*por mês, pela última renda/);
  assert.match(html, />Valor<\/p>/);
  assert.match(html, /valor das Finanças/);
  assert.match(html, /Contratos anteriores[\s\S]*href="\/inquilinos\/i[0-9a-z]+"[\s\S]*Maria Teste[\s\S]*01\/01\/2024 a 31\/05\/2026/);
  assert.match(html, /Períodos sem inquilino/);
  assert.doesNotMatch(html, /yield|VPT|bucket|role="group"|Sem morada|Documentos|Recibos|Despesas|Atualizações/i);
  assert.equal(await pagina("v", "documentos"), html, "?tab= antigo é ignorado");

  preparar();
  const semData = await pagina("v", "xpto");
  assert.equal(vagas(semData), 1);
  assert.match(semData, /Vaga, sem data de saída na app/);
  assert.doesNotMatch(semData, /Podia render|Contratos anteriores|Períodos sem inquilino/);

  preparar({ property: casa({ dicofre: "182341", vpt: null }), benchmarks });
  const mercado = await pagina();
  assert.match(mercado, /720[\s\S]*por mês, pelo mercado/);
  assert.match(mercado, /120\s000[\s\S]*estimativa/);
  assert.doesNotMatch(mercado, /valor das Finanças/);

  preparar({ property: casa({ vpt: null, typology: null, area_m2: null }) });
  const semNada = await pagina();
  assert.doesNotMatch(semNada, />Valor<|Podia render|<details class="rounded|>·</, "sem traços nem zeros");
}

async function verificarEstados() {
  const casos = [
    [casa({ status: "arrendado" }), "Arrendada, sem contrato na app", true, true],
    [casa({ status: "outro" }), "Uso próprio", true, true],
    [casa({ matriz_article: "123456-R-7" }), "Terreno", false, false],
    [casa({ status: "terreno" }), "Terreno", null, false],
    [casa({ status: "vendido" }), "Vendida", false, false],
  ];
  for (const [property, rotulo, comValor, comContrato] of casos) {
    preparar({ admin: true, property, contracts: [contrato()] });
    const html = await pagina();
    assert.ok(html.includes(rotulo), rotulo);
    assert.equal(vagas(html), 0, `${rotulo} nunca diz vaga`);
    assert.doesNotMatch(html, /Podia render|a hoje/, rotulo);
    if (comValor !== null) assert.equal(/valor das Finanças/.test(html), comValor, rotulo);
    assert.equal(tem(html, "ContractFormButton"), true, "editar contrato anterior");
    preparar({ admin: true, property });
    assert.equal(tem(await pagina(), "ContractFormButton"), comContrato, `criar contrato: ${rotulo}`);
  }
  preparar({ contracts: [contrato({ end_date: null })] });
  const semFim = await pagina();
  assert.match(semFim, /desde 01\/01\/2024/);
  assert.doesNotMatch(semFim, /a hoje|>·</);
}

async function verificarPapeisEDocumentos() {
  for (const admin of [false, true]) {
    preparar({ admin, contracts: [contrato()] });
    const html = await pagina();
    for (const form of ["PropertyFormButton", "DeletePropertyButton", "QuotaEvidence", "ContractFormButton", "DeleteContractButton", "Carregar"]) {
      assert.equal(tem(html, form), admin, `${form} admin=${admin}`);
    }
    assert.equal(html.includes("Documentos"), admin, "sem documentos, a secção só existe para admin");
    assert.ok(!tem(html, "ExpenseFormButton") && !tem(html, "EndContractButton"));
    preparar({ admin, docs: [{ escopo: "123456-U-20-A" }, { escopo: "outro" }] });
    assert.match(await pagina(), new RegExp(`data-docs="1" data-admin="${admin}"`));
  }
}

async function verificarDetalhes() {
  const recibo = (n, over) => ({ id: `r${n}`, property_id: "v", ref_month: "2026-03-01", issue_date: "2026-03-02",
    receipt_number: `900/${n}`, amount: 400, cancelled: false, ...over });
  preparar({
    property: casa({ address: "Rua Inventada 1" }),
    owners: [{ property_id: "v", landlord_id: "l", quota: 50 }], landlords: [{ id: "l", name: "SENHORIO SINTÉTICO COMPLETO" }],
    receipts: [recibo(0, { cancelled: true }), ...Array.from({ length: 30 }, (_, i) => recibo(i + 1))],
    expenses: [{ id: "d", property_id: "v", expense_date: "2025-12-31", category: "imi", amount: 50, landlord_id: null, description: "nota sintética", origem: "registada" }],
    contracts: [contrato()],
    rentUpdates: [{ id: "u", contract_id: "c", effective_date: "2025-01-01", old_rent: 390, new_rent: 400, reason: "coeficiente" }],
  });
  const html = await pagina();
  const detalhes = html.slice(html.indexOf("<summary"));
  for (const texto of ["Rua Inventada 1", "Senhorio Sintético Completo", "50", "Últimos recibos", "Despesas", "nota sintética", "Períodos sem inquilino", "Atualizações de renda"]) {
    assert.ok(detalhes.includes(texto), texto);
  }
  assert.ok(!html.includes("900/0"), "recibo anulado escondido");
  assert.equal((html.match(/900\/\d+/g) || []).length, 24);
  preparar({ erroEm: "receipts" });
  await assert.rejects(pagina(), /receipts/);
}

async function verificarRotas() {
  preparar({ property: casa({ status: "arrendado" }), contracts: [contrato({ status: "ativo", end_date: null })] });
  await assert.rejects(pagina(), /REDIRECT:\/inquilinos\/i[0-9a-z]+/, "com contrato ativo, a ficha é a do inquilino");
  preparar();
  await assert.rejects(pagina("inexistente"), /404/);
}

async function main() {
  await verificarVaga(); await verificarEstados(); await verificarPapeisEDocumentos();
  await verificarDetalhes(); await verificarRotas();
  console.log("OK: fração sem contrato (estado único, números, secções só com conteúdo, papéis, redirect e 404).");
}
main().catch((erro) => { console.error(erro); process.exitCode = 1; });
