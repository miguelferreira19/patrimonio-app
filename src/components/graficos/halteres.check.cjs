const assert = require("node:assert/strict");
const { html, conta } = require("./ensaio.cjs");
const { Halteres } = require("./halteres.tsx");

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

halteres();
console.log("OK: halteres (SSR sintético).");
