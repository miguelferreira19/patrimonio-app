const assert = require("node:assert/strict");
const { html, conta, semChoque } = require("./ensaio.cjs");
const { MapaDeAreas } = require("./mapa-areas.tsx");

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
  // Nada de tiras: cada caixa tem pelo menos 44 px nos dois lados (telemóvel).
  const lados = [...r.split("hidden aspect")[0].matchAll(/width:max\(calc\(([\d.]+)% - 2px\), 2px\);height:max\(calc\(([\d.]+)%/g)];
  assert.equal(lados.length, 3);
  for (const [, w, h] of lados) assert.ok(w * 3.43 >= 46 && h * 4.29 >= 46, `${w} x ${h}`);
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

mapa();
console.log("OK: mapa-areas (SSR sintético).");
