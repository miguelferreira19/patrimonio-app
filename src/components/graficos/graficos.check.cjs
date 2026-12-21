// SSR com dados sintéticos; sem servidor Next nem sessão.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const raiz = process.cwd();
const carregar = Module._load;
Module._load = function (nome, parent, main) {
  if (nome === "next/link") return ({ children, ...props }) => React.createElement("a", props, children);
  return carregar.call(this, nome.startsWith("@/") ? path.join(raiz, "src", nome.slice(2)) : nome, parent, main);
};
for (const extensao of [".ts", ".tsx"]) {
  require.extensions[extensao] = (modulo, ficheiro) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(ficheiro, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
      fileName: ficheiro,
    });
    modulo._compile(outputText, ficheiro);
  };
}
const { BarrasMes } = require("./barras-mes.tsx");
const { MapaDeAreas } = require("./mapa-areas.tsx");
const { Halteres } = require("./halteres.tsx");
const html = (componente, props) => renderToStaticMarkup(React.createElement(componente, props)).replace(/[\u00a0\u202f]/g, " ");
const conta = (texto, padrao) => (texto.match(padrao) || []).length;
// A animação acaba em opacity 1: nunca no mesmo elemento que a opacidade de seleção.
const semChoque = (r) => assert.doesNotMatch(r, /class="[^"]*(celula-in[^"]*opacity-45|opacity-45[^"]*celula-in)/);

function barras() {
  assert.equal(html(BarrasMes, { meses: [] }), "");
  const mes = (chave, over = {}) => ({ mes: chave, recebido: 0, emAtraso: 0, porReceber: 0, semRecibos: 0, ...over });
  const r = html(BarrasMes, { meses: [
    mes("2026-10-01", { recebido: 900 }),
    mes("2026-11-01", { recebido: 14230, emAtraso: 438 }),
    mes("2026-12-01", { porReceber: 500, semRecibos: 300 }),
  ] });
  assert.ok(r.includes('aria-label="novembro 2026: recebido 14 230 €, em atraso 438 €"'), r);
  assert.ok(r.includes('aria-label="dezembro 2026: recebido 0 €, por receber 500 €, sem recibos importados 300 €"'));
  assert.equal(conta(r, /aria-pressed="true"/g), 1);
  assert.match(r, /aria-pressed="true" aria-label="novembro/);
  assert.match(r, /novembro de 2026/);
  assert.match(r, /aria-live="polite"/);
  assert.equal(conta(r, /opacity-45/g), 2);
  semChoque(r);
  const um = html(BarrasMes, { meses: [mes("2026-11-01")] });
  assert.doesNotMatch(um, /NaN|Infinity/);
  assert.equal(conta(um, /aria-pressed="true"/g), 1);
}

function mapa() {
  assert.equal(html(MapaDeAreas, { vistas: [] }), "");
  assert.equal(html(MapaDeAreas, { vistas: [{ id: "v", rotulo: "Valor", areas: [{ id: "z", nome: "Zero", valor: 0 }] }] }), "");
  const areas = [
    { id: "a", nome: "Prédio Pequeno", valor: 200 },
    { id: "b", nome: "Prédio Grande", valor: 700, href: "/imoveis/x", detalhe: "3 frações", tom: "futuro" },
    ...[1, 2, 3].map((i) => ({ id: `t${i}`, nome: `Miúdo ${i}`, valor: 1 })),
  ];
  const vistas = [{ id: "v", rotulo: "Valor", areas }, { id: "r", rotulo: "Renda", areas }];
  const r = html(MapaDeAreas, { vistas, sufixo: "por mês", legenda: [{ tom: "futuro", texto: "Renda baixa" }] });
  assert.ok(r.includes('aria-label="Prédio Grande: 700 € por mês, 78%" aria-pressed="true"'), r);
  assert.equal(conta(r, /aria-label="Outros \(3\): 3 € por mês/g), 2, "um em cada formato");
  assert.doesNotMatch(r, /Miúdo/);
  // Nada de tiras: cada caixa tem pelo menos 24 px nos dois lados (telemóvel).
  const lados = [...r.split("hidden aspect")[0].matchAll(/width:max\(calc\(([\d.]+)% - 2px\), 2px\);height:max\(calc\(([\d.]+)%/g)];
  assert.equal(lados.length, 3);
  for (const [, w, h] of lados) assert.ok(w * 3.43 >= 24 && h * 2.57 >= 24, `${w} x ${h}`);
  assert.ok(r.indexOf('aria-live="polite"') < r.indexOf('aria-label="Prédio Grande'), "o painel vem antes do mapa");
  assert.match(r, /truncate[^>]*>Prédio Grande</);
  assert.match(r, /href="\/imoveis\/x"/);
  assert.match(r, /3 frações/);
  assert.match(r, /Renda baixa/);
  assert.match(r, />Renda<\/button>/);
  const sair = html(MapaDeAreas, { vistas: vistas.slice(0, 1), seSair: true });
  assert.match(sair, /Se perderes esta renda: menos 700 € por mês/);
  assert.match(sair, /78% de tudo o que entra/);
  assert.doesNotMatch(sair, /aria-label="Ver por"/);
  // O anel de seleção vive num filho: o outline do botão fica para o foco.
  assert.doesNotMatch(r, /<button[^>]*class="[^"]*outline-3/);
  assert.equal(conta(r, /<span[^>]*class="[^"]*outline-3/g), 2);
  semChoque(r);
}

function halteres() {
  assert.equal(html(Halteres, { itens: [] }), "");
  const itens = Array.from({ length: 8 }, (_, i) => ({ id: `h${i}`, nome: `Casa ${i}`, hoje: 295, mercado: 300 + i * 50, href: i ? undefined : "/x" }));
  itens.push({ id: "m", nome: "Sem mercado", hoje: 0, mercado: 0 });
  const r = html(Halteres, { itens });
  assert.equal(conta(r, /<li /g), 6);
  assert.match(r, /Ver todas \(9\)/);
  assert.match(r, /Ordenar pela diferença.*>Em euros<.*>Em percentagem</);
  assert.ok(r.indexOf("Casa 7") < r.indexOf("Casa 2"), "maior diferença primeiro");
  assert.match(r, /hoje 295 €/);
  assert.match(r, /mercado 650 €/);
  assert.doesNotMatch(r, /NaN|Infinity/);
}

barras();
mapa();
halteres();
console.log("OK: barras por mês, mapa de áreas e halteres (SSR sintético).");
