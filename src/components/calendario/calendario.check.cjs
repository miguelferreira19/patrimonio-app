const assert = require("node:assert/strict");
const { carregar } = require("../carregar.cjs");

function calendario() {
  const m = carregar("src/lib/portfolio/calendario.ts");
  const prazo = (id, dia, valor, estimado = false, feito = false) =>
    ({ id, dia, valor, estimado, feito, titulo: id, senhorio: null, tipo: "imi" });
  const prazos = [prazo("passado", "2026-11-12", 999), prazo("hoje", "2026-11-13", null),
    prazo("estimado", "2026-12-01", 100.12, true), prazo("feito", "2026-12-02", 999, false, true),
    prazo("90dias", "2027-02-11", 20.23), prazo("91dias", "2027-02-12", 999),
    prazo("ultimo", "2027-10-31", 10), prazo("fora", "2027-11-01", 999)];
  const c = m.calendarioVisivel(prazos, "2026-11-13");
  assert.equal(c.meses.length, 12);
  assert.equal(c.meses[0].mes, "2026-11-01");
  assert.equal(c.meses.at(-1).mes, "2027-10-01");
  assert.deepEqual(c.meses.flatMap((g) => g.prazos.map((p) => p.id)),
    ["hoje", "estimado", "feito", "90dias", "91dias", "ultimo"]);
  assert.equal(c.proximo.id, "hoje");
  assert.equal(c.valor90Dias, 120.35);
  assert.equal(c.incluiEstimativas, true);
  assert.equal(m.calendarioVisivel([], "2026-12-31").proximo, null);
  const cartas = ["r1", "r2"].map((id) => ({ ...prazo(id, "2026-11-13", 50), tipo: "renda" }));
  const comCartas = m.calendarioVisivel([...cartas, prazo("imi", "2026-11-30", 10)], "2026-11-13");
  assert.equal(comCartas.valor90Dias, 10, "o ganho das subidas não é dinheiro a pagar");
  assert.equal(comCartas.tituloDoProximo, "Enviar 2 cartas de atualização de renda");
  assert.deepEqual(m.juntarCartas(comCartas.meses[0].prazos).map((g) => g.length), [2, 1]);
}

async function verificarCalendarioVisivel() {
  const { renderToStaticMarkup } = require("react-dom/server");
  const pagina = carregar("src/components/calendario/calendario.tsx", {
    "@/lib/portfolio/financas-load": { carregarCalendario: async () => ({ hoje: "2026-11-13", prazos: [
      { id: "imi", dia: "2026-11-30", titulo: "IMI de ensaio", valor: 100, feito: false },
    ] }) },
    "@/components/botao-feito": { BotaoFeito: () => null },
  }).default;
  const html = renderToStaticMarkup(await pagina({ isAdmin: false }));
  assert.match(html, /30 nov/);
  assert.doesNotMatch(html, /30\/11\/2026|Sem prazos neste mês|dez 2026/);
}

calendario();
verificarCalendarioVisivel().then(() => console.log("OK: Calendário, meses, cartas juntas e valores (dados sintéticos)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
