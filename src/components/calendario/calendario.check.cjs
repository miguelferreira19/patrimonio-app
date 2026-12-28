const assert = require("node:assert/strict");
const { carregar } = require("../carregar.cjs");

function calendario() {
  const m = carregar("src/lib/portfolio/calendario.ts");
  const prazo = (id, dia, valor, estimado = false, feito = false) =>
    ({ id, dia, valor, estimado, feito, titulo: id, senhorio: null, tipo: "imi", pagamento: true });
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
  const cartas = ["r1", "r2"].map((id) => ({ ...prazo(id, "2026-11-13", 50), tipo: "renda", pagamento: false }));
  const comCartas = m.calendarioVisivel([...cartas, prazo("imi", "2026-11-30", 10)], "2026-11-13");
  assert.equal(comCartas.valor90Dias, 10, "o ganho das subidas não é dinheiro a pagar");
  assert.equal(comCartas.tituloDoProximo, "Enviar 2 cartas de subida de renda");
  assert.deepEqual(m.porData(comCartas.meses[0].prazos).map((d) => d.prazos.length), [2, 1]);
}

async function ecra(prazos, isAdmin = false, hoje = "2026-11-13") {
  const { createElement } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const pagina = carregar("src/components/calendario/calendario.tsx", {
    "@/lib/portfolio/financas-load": { carregarCalendario: async () => ({ hoje, prazos }) },
    "@/components/botao-feito": { BotaoFeito: ({ chaves }) => createElement("i", null, `BOTAO[${chaves}]`) },
  }).default;
  const html = renderToStaticMarkup(await pagina({ isAdmin }));
  return { html, texto: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") };
}
const vezes = (texto, parte) => texto.split(parte).length - 1;
const dado = (id, dia, tipo, valor, o = {}) => ({ id, dia, tipo, valor, titulo: `Prazo ${id}`,
  estimado: false, senhorio: null, feito: false, pagamento: tipo === "imi", ...o });
const imi = (id, valor, o) => dado(id, "2027-05-31", "imi", valor, { estimado: true, senhorio: `Pessoa ${id}`, ...o });

async function verificarCalendarioVisivel() {
  const { html, texto } = await ecra([dado("imi", "2026-11-30", "imi", 100)]);
  assert.match(texto, /30 nov/);
  assert.doesNotMatch(texto, /30\/11\/2026|Sem prazos|dez 2026|BOTAO/);
  assert.match(texto, /A pagar nos próximos 90 dias 100 €/);
  assert.equal(vezes(texto, "Prazo imi"), 2, "uma no topo (mesmo dia do próximo pagamento) e uma na lista");
  assert.doesNotMatch(html, /<details/);
  assert.match((await ecra([])).texto, /Sem prazos/);
}

async function verificarUmaLinhaPorData() {
  const prazos = [imi("a", 100), imi("b", 200), imi("c", null)];
  const { html, texto } = await ecra([dado("carta", "2026-11-20", "renda", 240), ...prazos], true);
  assert.equal(vezes(html, "Ver quais"), 1);
  assert.match(texto, /Próximo pagamento 31 mai 2027 · IMI 300 € falta saber 1 valor estimado/);
  assert.match(texto, /IMI Ver quais/);
  assert.match(texto, /valor por saber/);
  assert.doesNotMatch(texto, /·\s*€|90 dias|Sem prazos/);
  assert.equal(vezes(texto, "BOTAO["), 4, "um botão por prazo, nenhum de grupo");
  assert.doesNotMatch((await ecra(prazos)).texto, /BOTAO/);
  assert.equal(vezes(texto, "300 €"), 2, "topo e linha da data");
  assert.equal(vezes(texto, "falta saber 1 valor"), 2);
  const { html: nadaHtml, texto: nada } = await ecra([imi("a", null), imi("b", null)]);
  assert.equal(vezes(nada, "valor por saber"), 4, "topo, resumo e os dois prazos");
  assert.doesNotMatch(nada, /·/);
  assert.doesNotMatch(nadaHtml, /title="Sem dados"/);
  assert.doesNotMatch(nada, /0 €|estimado Ver/);
  const entrega = (await ecra([dado("irs", "2027-06-30", "irs", null)])).texto;
  assert.doesNotMatch(entrega, /valor por saber|Próximo pagamento/);
}

async function verificarFeitos() {
  const parcial = (await ecra([imi("a", 1, { feito: true }), imi("b", 2), imi("c", 3)])).texto;
  assert.match(parcial, /1 de 3 feitos/);
  const todos = (await ecra([imi("a", 1, { feito: true }), imi("b", 2, { feito: true })])).html;
  assert.match(todos.slice(0, todos.indexOf("</summary>")), />Feito</);
  const carta = (await ecra([imi("a", 30, { feito: true }),
    dado("x", "2027-05-31", "renda", 240), dado("y", "2027-05-31", "renda", 120)])).texto;
  assert.match(carta, /Enviar 2 cartas de subida de renda Mais 360 € por ano\. Ver quais/);
  assert.doesNotMatch(carta, /por saber|Próximo pagamento/);
}

calendario();
verificarCalendarioVisivel().then(verificarUmaLinhaPorData).then(verificarFeitos)
  .then(() => console.log("OK: Calendário, uma linha por data, valores e feitos (dados sintéticos)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
