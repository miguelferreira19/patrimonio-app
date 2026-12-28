// Self-check das Despesas: período por omissão e ecrã, com dados sintéticos.
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { carregar } = require("../carregar.cjs");

const texto = (html) => html.replace(/<span class="money-minor[^>]*>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

function periodo() {
  const { periodoDasDespesas: p } = carregar("src/components/rentabilidade/periodo.ts");
  assert.deepEqual(p({ imovel: "a" }, "2026-12-28"), { imovel: "a", de: "2026-01", ate: "2026-12" });
  assert.deepEqual(p({}, "2027-01-03"), { de: "2027-01", ate: "2027-01" });
  assert.deepEqual(p({ de: "2025-03" }, "2026-12-28"), { de: "2025-03" });
  assert.deepEqual(p({ ate: "2025-03" }, "2026-12-28"), { ate: "2025-03" });
}

let filtros;
let raw;
const formatoReal = carregar("src/lib/format.ts");
const formato = { ...formatoReal, todayISO: () => "2026-12-28" };

async function pagina(q) {
  const Pagina = carregar("src/components/rentabilidade/despesas.tsx", {
    "next/link": { default: ({ children, ...p }) => React.createElement("a", p, children) },
    "@/lib/format": formato, "../format": formato,
    "@/lib/portfolio": { getSnapshotComRaw: async () => ({ raw }) },
    ".": {}, "./gestao-load": {},
    "@/components/gestao/operacional": {
      ScopeFilters: (p) => { filtros = p.q; return null; }, OwnerSelection: () => null,
    },
  }).default;
  const html = renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve(q) }));
  return { html, t: texto(html) };
}

const despesa = (id, expense_date, amount, resto = {}) => ({ id, expense_date, amount, category: "imi",
  property_id: "p1", landlord_id: null, description: null, origem: "registada", ...resto });

(async () => {
  periodo();
  raw = { properties: [{ id: "p1", name: "Casa de ensaio", address: "Rua 1", matriz_article: "1-U-1" }],
    owners: [{ property_id: "p1", landlord_id: "s1", quota: 100 }], landlords: [{ id: "s1", name: "Pessoa de ensaio" }],
    expenses: [despesa("a", "2025-12-31", 200)] };

  // Ano corrente vazio: nunca um zero que parece certo.
  const vazio = await pagina({ imovel: "p1" });
  assert.deepEqual([filtros.de, filtros.ate], ["2026-01", "2026-12"]);
  assert.match(vazio.t, /Ainda por conhecer/);
  assert.match(vazio.t, /Em 2025 foram 200,00 €/);
  assert.doesNotMatch(vazio.t, /(^| )0(,00)? €/);
  assert.match(vazio.html, /href="\/financas\?tab=despesas&amp;imovel=p1&amp;de=2025-01&amp;ate=2025-12"/);
  assert.match(vazio.html, /href="\/financas\?tab=despesas&amp;imovel=p1" aria-current="page"/);
  for (const ano of [2025, 2024, 2023]) assert.match(vazio.html, new RegExp(`de=${ano}-01&amp;ate=${ano}-12`));
  assert.match(vazio.html, /href="\/financas\?tab=impostos"/);

  // Só chegou o Imposto do Selo: o total é pequeno e o ecrã diz que falta o resto.
  raw.expenses.push(despesa("s", "2026-05-01", 5, { category: "selo", origem: "portal" }));
  const parte = await pagina({});
  assert.match(parte.t, /Total, jan 2026 a dez 2026.*Ainda não chegaram todas.*Em 2025 foram 200,00 €/);
  assert.doesNotMatch((await pagina({ de: "2025-01", ate: "2025-12" })).t, /Ainda não chegaram/);

  // Ano anterior com despesas: etiquetas, ordem por data, 10 à vista e o resto fechado.
  raw.expenses = Array.from({ length: 12 }, (_, i) => despesa(`d${i}`, `2025-01-${String(i + 1).padStart(2, "0")}`, 10));
  raw.expenses.push(despesa("c", "2025-12-31", 50, { category: "condominio", description: "Quota anual", origem: "estimada" }));
  const cheio = await pagina({ de: "2025-01", ate: "2025-12" });
  assert.deepEqual([filtros.de, filtros.ate], ["2025-01", "2025-12"]);
  assert.match(cheio.t, /170,00 €.*inclui valores estimados/);
  assert.match(cheio.t, /Por tipo IMI 120,00 € Condomínio 50,00 €/);
  assert.match(cheio.t, /Quota anual 31\/12\/2025 · Casa de ensaio.*50,00 € Estimado/);
  assert.match(cheio.t, /Ver as outras 3/);
  assert.doesNotMatch(cheio.t, /\bimi\b|condominio/);
  assert.match(cheio.html, /de=2025-01&amp;ate=2025-12" aria-current="page"/);

  // Só um ano inteiro acende a pílula.
  for (const q of [{ de: "2025-01", ate: "2026-12" }, { de: "2025-03", ate: "2025-06" }])
    assert.doesNotMatch((await pagina(q)).html, /aria-current="page"/);

  // Pesquisa sem resultados e quota desconhecida não são zeros.
  assert.match((await pagina({ q: "nada" })).t, /Nenhuma despesa corresponde aos filtros/);
  raw.expenses = [despesa("x", "2026-03-01", 40, { landlord_id: "s2" })];
  raw.owners = [];
  const semQuota = await pagina({});
  assert.match(semQuota.t, /Por conhecer/);
  assert.match(semQuota.t, /quota desconhecida/);
  assert.doesNotMatch(semQuota.t, /(^| )0(,00)? €/);
  console.log("OK: Despesas (dados sintéticos).");
})().catch((erro) => { console.error(erro); process.exitCode = 1; });
