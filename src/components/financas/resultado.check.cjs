// Self-check do ecrã de Resultado, com dados sintéticos.
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { carregar } = require("../carregar.cjs");

const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const casa = (id, nome) => ({ property: { id, name: nome, address: `Rua ${id}`, matriz_article: `1-U-${id}` }, contracts: [] });
const recibo = (property_id, amount) => ({ property_id, ref_month: "2026-07-01", amount });
const imi = (property_id, amount) => ({ property_id, category: "imi", expense_date: "2025-12-31", amount, origem: "registada", landlord_id: null });

async function pagina({ correntes, recibos, despesas, paradas = [], horizon = "2026-07-01" }) {
  const snap = { fronteiraComum: "2026-07-01", horizon, faixaMeses: ["2026-07-01"], correntes };
  const raw = { expenses: despesas, owners: [], landlords: [] };
  const Resultado = carregar("src/components/financas/resultado.tsx", {
    "next/link": { default: ({ children, ...p }) => React.createElement("a", p, children) },
    "@/lib/portfolio": { getSnapshotComRaw: async () => ({ snap, raw }) },
    "@/lib/portfolio/gestao-load": { getReceiptsInPeriod: async () => recibos },
    "@/lib/portfolio/insights": { fontesParadas: () => paradas },
    "@/lib/portfolio/entradas": { entradasPorMes: () => [] },
    "@/lib/portfolio/valor": { valorPorInteiro: () => null },
    "@/lib/gestao": { quotasDeclarantes: () => new Map(), scopedExpense: (e) => ({ amount: e.amount }) },
    "@/components/graficos/barras-mes": { BarrasMes: () => null },
  }).default;
  return renderToStaticMarkup(await Resultado({}));
}

(async () => {
  const html = await pagina({
    correntes: [casa("1", "Casa cara"), casa("2", "Casa boa"), casa("3", "Casa parada"), casa("4", "Casa em falta")],
    recibos: [recibo("1", 900), recibo("2", 300)],
    despesas: [imi("1", 800), imi("4", 50)],
    horizon: "2026-11-01", paradas: [{ nome: "herança de ensaio" }],
  });
  const t = texto(html);
  assert.match(t, /cerca de .+? € por mês, antes de IRS Dados até jul 2026/);
  assert.doesNotMatch(t.split("Para onde vai a renda")[0], /De ago 2025/);
  assert.match(t, /Dados até jul 2026\. Acaba aqui porque a herança de ensaio não tem recibos/);
  assert.match(t.split("Detalhes")[1], /De ago 2025 a jul 2026/);
  // Custos por tipo à vista, logo abaixo da cascata.
  assert.doesNotMatch(t, /De que são os custos/);
  assert.match(t, /Para onde vai a renda .*Custos por tipo IMI 850 € Ainda não há condomínio de 2025/);
  assert.match(t, /Ainda não há IMI nem condomínio de 2026 registados/);
  // Por prédio: ordem, barra e sinal pelo resultado; zeros escondidos.
  const predios = html.split(">Por prédio<")[1].split("Todas as frações")[0];
  assert(predios.indexOf("Casa boa") < predios.indexOf("Casa cara"));
  assert.deepEqual([...predios.matchAll(/aria-valuenow="([^"]+)"/g)].map((m) => Math.round(Number(m[1]))), [100, 33, 0]);
  assert.match(texto(predios), /−50 €/);
  assert.doesNotMatch(predios, /Casa parada/);
  assert.match(texto(predios), /1 sem renda nem custos neste período/);
  const fracoes = html.split("Todas as frações")[1];
  assert.match(texto(fracoes), /^ ?\(3\)/);
  assert.doesNotMatch(fracoes, /Casa parada/);
  assert.match(texto(fracoes), /1 sem renda nem custos neste período/);
  assert.doesNotMatch(texto(fracoes), /Custos 0 €/);

  // Sem custos: nem linha nem barra a zero na cascata.
  const limpo = await pagina({ correntes: [casa("2", "Casa boa")], recibos: [recibo("2", 300)], despesas: [] });
  const cascata = limpo.split("Para onde vai a renda")[1].split("</section>")[0];
  assert.doesNotMatch(cascata, />Custos</);
  assert.equal(cascata.match(/barra-cresce/g).length, 2);
  assert.doesNotMatch(texto(limpo), /Acaba aqui|sem renda nem custos|Custos 0 €/);
  console.log("OK: Resultado (dados sintéticos).");
})().catch((erro) => { console.error(erro); process.exitCode = 1; });
