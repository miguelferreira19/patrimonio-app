// Self-check do ecrã de Indicadores, com dados sintéticos.
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { carregar } = require("../carregar.cjs");

const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const { addMonthsKey, lastMonthsKeys } = carregar("src/lib/format.ts");
const FIM = "2026-07-01";
const contrato = { id: "c1", rent: 500, start_date: "2020-01-01", end_date: null, status: "ativo", tenant_name: "Pessoa de ensaio" };
const casa = {
  property: { id: "1", name: "Casa de ensaio", matriz_article: "1-U-1", address: "Rua 1", status: "arrendado", typology: "T2", area_m2: 100, vpt: 90000 },
  contracts: [contrato], activeContract: contrato, corrente: true, titulares: [], vazios: [], rendaAtualizavel: null,
  mercado: { estimatedValue: 150000, benchmarkRentM2: 7, deviation: -0.29 },
};
const snap = { fronteiraComum: FIM, horizon: FIM, faixaMeses: [FIM], correntes: [casa], ativos: [casa],
  arrears: { rows: [{ contractId: "c1", stale: false, severity: "ok", cadence: null, debt: 500 }] },
  expectedByContract: { c1: 500 }, insightState: [], hoje: "2026-08-20", fontes: [] };
const recibo = (ref_month, amount) => ({ property_id: "1", ref_month, amount });
const imi = (ano, amount) => ({ property_id: "1", category: "imi", expense_date: `${ano}-05-31`, amount, origem: "registada", landlord_id: null });

async function pagina({ recibos, carteira = snap, despesas = [imi(2026, 1680), imi(2025, 1500), imi(2023, 1500)] }) {
  const pedidos = [];
  const raw = { expenses: despesas, owners: [], landlords: [], payments: lastMonthsKeys(12, FIM).map((ref_month) => ({ contract_id: "c1", ref_month, amount: 500 })) };
  const Indicadores = carregar("src/components/financas/indicadores.tsx", {
    "next/link": { default: ({ children, ...p }) => React.createElement("a", p, children) },
    "@/lib/portfolio": { getSnapshotComRaw: async () => ({ snap: carteira, raw }) },
    "@/lib/portfolio/gestao-load": { getReceiptsInPeriod: async (de, ate) => { pedidos.push([de, ate]); return recibos; } },
  }).default;
  return { html: renderToStaticMarkup(await Indicadores({ isAdmin: false })), pedidos };
}

(async () => {
  const atual = lastMonthsKeys(12, FIM).map((m) => recibo(m, 500));
  const antes = lastMonthsKeys(12, addMonthsKey(FIM, -12)).map((m) => recibo(m, 500));
  const { html, pedidos } = await pagina({ recibos: [...atual, ...antes] });
  const t = texto(html);
  assert.deepEqual(pedidos, [["2024-08-01", FIM]], "24 meses numa só leitura");
  assert.match(t, /De cada 100 € de renda ficam 72 € nos 12 meses até jul 2026, antes de IRS/);
  assert.match(t, /menos 3 € do que no ano anterior/);
  assert.match(t, /Este ano contra o anterior .*Renda .*Custos .*\+12%.*Resultado .*-?4%/);
  assert.match(t, /ago 2025 a jul 2026.*ago 2024 a jul 2025/);
  assert.match(t, /medido/);
  assert.match(t, /estimado/);
  assert.match(t, /-3 pontos, pior/);
  assert.match(t, /Onde ganhar mais Não se somam\. Cobrar o que está em atraso/);
  assert.match(t, /uma vez/);
  assert.match(t, /O que falta saber .*empréstimos nem seguros de renda/);
  assert.match(t, /Ainda não há condomínio de 2024|Ainda não há IMI nem condomínio de 2024/);
  assert.match(t, /Detalhes/);
  assert.match(html, /grid-cols-2/);
  assert.doesNotMatch(html, /text-perda(?!-)|—|!<\//);

  // IMI de um ano muito abaixo do outro, ou obras sem 36 meses: faltam despesas, só a renda se compara.
  for (const despesas of [[imi(2026, 1680), imi(2025, 700), imi(2023, 1500)], [imi(2026, 1680), imi(2025, 1500)]]) {
    const parcial = texto((await pagina({ recibos: [...atual, ...antes], despesas })).html);
    assert.match(parcial, /Custos e resultado não se comparam: faltam despesas de um dos anos/);
    assert.doesNotMatch(parcial, /do que no ano anterior|pontos, pior/);
  }

  // 11 meses no ano anterior: não há comparação.
  const curto = texto((await pagina({ recibos: [...atual, ...antes.slice(1)] })).html);
  assert.doesNotMatch(curto, /ano anterior \d|do que no ano anterior|Este ano contra o anterior|pontos/);

  // Sem nada: sem NaN nem Infinity.
  const nada = texto((await pagina({ recibos: [], despesas: [], carteira: { ...snap, correntes: [], ativos: [], arrears: { rows: [] } } })).html);
  assert.doesNotMatch(nada, /NaN|Infinity|Onde ganhar mais|Este ano contra/);
  assert.match(nada, /Sem rendas nos 12 meses até jul 2026/);
  console.log("OK: Indicadores (dados sintéticos).");
})().catch((erro) => { console.error(erro); process.exitCode = 1; });
