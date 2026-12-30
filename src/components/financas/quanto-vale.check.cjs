// Self-check do ecrã de Valor, com dados sintéticos.
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { carregar } = require("../carregar.cjs");

const { ativo } = carregar("src/lib/portfolio/ativo-ensaio.ts");
const viseu = (id, extra) => ({ ...ativo(id, { dicofre: "182341", matriz: `1-U-${id}-A`, ...extra }), contracts: [], vazios: [] });
const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
async function pagina(ativos) {
  const snap = { ativos, nomesCurtos: Object.fromEntries(ativos.map((a) => [a.property.id, a.property.name])) };
  const Pagina = carregar("src/components/financas/quanto-vale.tsx", {
    "next/link": { default: ({ children, ...p }) => React.createElement("a", p, children) },
    "@/lib/portfolio": { getSnapshot: async () => snap },
  }).default;
  return renderToStaticMarkup(await Pagina());
}

(async () => {
  const casas = Array.from({ length: 8 }, (_, i) => viseu(String(i + 1), { renda: 350 }));
  const html = await pagina([...casas, viseu("v", { status: "vago" }), viseu("q", { renda: 300, quota: 10 }),
    viseu("l", { typology: "Loja", vpt: 40000 }), viseu("g", { typology: "Garagem", vpt: 9000 }), viseu("r", { matriz: "1-R-4" }), viseu("t", { matriz: "1-R-5", terreno: 1000 })]);
  const t = texto(html);
  // 9 casas inteiras e 10% de outra, a 100 m²: 910 m² entre 1512 e 1840.
  assert.match(t, /Vazias, as 10 casas vendiam-se por 1,4 a 1,7 milhões de euros/);
  assert.match(t, /9 têm inquilino, e isso costuma baixar o preço/, "o aviso está à vista, não nos detalhes");
  assert.match(t, /Hoje 3 100 € No mercado 6 300 €/);
  assert.match(t, /Livres para vender 1 casa .*Casa v 130 000 € a 205 000 €.*sem renda · mercado 700 €.*confiança média/);
  assert.match(t, /Com inquilino 9 casas/); assert.match(t, /Ver as outras 3/);
  assert.match(t, /Só a parte da família, 10%/);
  assert.match(t, /Fora do total .*1 loja 97 000 € a 192 000 €.*É o que se pede.*9 000 € nas Finanças.*1 terreno 5 000 € a 25 000 €.*terrenos rústicos.*1 terreno falta a área/);
  assert.doesNotMatch(html, /—|text-perda(?!-)/);
  assert.match(texto(await pagina([])), /Ainda não há casas com área/);
  const so = texto(await pagina([viseu("v", { status: "vago" })]));
  assert.doesNotMatch(so, /têm inquilino|Fora do total|E as rendas/, "secções vazias não aparecem");
  console.log("quanto-vale.check: OK (total, aviso do inquilino, lojas e terrenos à parte)");
})().catch((e) => { console.error(e); process.exit(1); });
