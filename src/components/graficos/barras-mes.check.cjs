const assert = require("node:assert/strict");
const { html, conta, semChoque } = require("./ensaio.cjs");
const { BarrasMes } = require("./barras-mes.tsx");

const mes = (chave, over = {}) => ({ mes: chave, recebido: 0, emAtraso: 0, porReceber: 0, semRecibos: 0, ...over });
const texto = (r) => r.replace(/<[^>]+>/g, "");
const barra = (r) => (r.match(/<div aria-hidden="true" class="[^"]*h-3[^"]*">(.*?)<\/div>/) || ["", ""])[1];
const mostra = (...meses) => html(BarrasMes, { meses });

function abertura() {
  assert.equal(mostra(), "");
  const r = mostra(
    mes("2026-10-01", { recebido: 900 }),
    mes("2026-11-01", { recebido: 14230, emAtraso: 438 }),
    mes("2026-12-01", { recebido: 100, porReceber: 500, semRecibos: 300 }),
  );
  assert.ok(r.includes('aria-label="novembro 2026: recebido 14 230 €, em atraso 438 €"'), r);
  assert.ok(r.includes('aria-label="dezembro 2026: recebido 100 €, por receber 500 €, sem informação 300 €"'), r);
  assert.equal(conta(r, /aria-pressed="true"/g), 1);
  assert.match(r, /aria-pressed="true" aria-label="dezembro/);
  assert.match(r, /dezembro de 2026/);
  assert.match(r, /aria-live="polite"/);
  assert.equal(conta(r, /opacity-45/g), 2);
  assert.match(r, /bg-futuro/);
  assert.match(texto(r), /recebido de 900 € esperados/);
  semChoque(r);
}

function barraDePartes() {
  const r = mostra(mes("2026-12-01", { recebido: 600, emAtraso: 300, semRecibos: 100 }));
  const partes = barra(r);
  assert.equal(conta(partes, /<span/g), 3, r);
  assert.deepEqual([...partes.matchAll(/flex-grow:(\d+)/g)].map((m) => Number(m[1])), [600, 300, 100]);
  assert.match(texto(r), /recebido de 1 ?000 € esperados/);
  assert.match(texto(r), /em atraso300 €sem informação100 €/);
  assert.doesNotMatch(texto(mostra(mes("2026-12-01", { recebido: 600 }))), /esperados/);
}

function comparacao() {
  const completo = (recebido, anoAnterior) => texto(mostra(mes("2026-11-01", { recebido, anoAnterior })));
  assert.match(completo(1500, 1200), /novembro de 2025: 1 ?200 €, mais 300 €/);
  assert.match(completo(900, 1200), /novembro de 2025: 1 ?200 €, menos 300 €/);
  assert.match(completo(1200.3, 1200), /novembro de 2025: 1 ?200 €, igual/);
  assert.match(completo(0, 0), /novembro de 2025: 0 €, igual/);
  assert.doesNotMatch(completo(900, null), /2025/);
  assert.doesNotMatch(completo(900, undefined), /2025/);
  const incompleto = texto(mostra(mes("2026-11-01", { recebido: 900, porReceber: 100, anoAnterior: 1200 })));
  assert.match(incompleto, /novembro de 2025: 1 ?200 €/);
  assert.doesNotMatch(incompleto, /mais|menos|igual|%/);
  const porEsclarecer = texto(mostra(mes("2026-09-01", { recebido: 900, incompleto: true, anoAnterior: 1200 })));
  assert.match(porEsclarecer, /setembro de 2025: 1 ?200 €/);
  assert.doesNotMatch(porEsclarecer, /mais|menos|igual/);
  assert.match(texto(mostra(mes("2027-01-01", { recebido: 5, anoAnterior: 5 }))), /janeiro de 2026: 5 €, igual/);
}

function vazio() {
  const um = mostra(mes("2026-11-01"));
  assert.doesNotMatch(um, /NaN|Infinity/);
  assert.equal(conta(um, /aria-pressed="true"/g), 1);
  assert.equal(barra(um), "");
}

abertura();
barraDePartes();
comparacao();
vazio();
console.log("OK: barras-mes (SSR sintético).");
