const assert = require("node:assert/strict");
const { html, conta, semChoque } = require("./ensaio.cjs");
const { BarrasMes } = require("./barras-mes.tsx");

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

barras();
console.log("OK: barras-mes (SSR sintético).");
