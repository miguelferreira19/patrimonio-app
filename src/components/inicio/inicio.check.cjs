const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const E = require("../ensaio.cjs");
const { tarefasDoInicio } = require("./tarefas.ts");
const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");

function verificarTarefas() {
  const { snap } = E.ensaio(true);
  assert.equal(snap.arrears.rows.find((r) => r.contractId === "c1").debt, 500, "dívida sintética de um mês");
  const prazos = Array.from({ length: 4 }, (_, i) => ({ id: `prazo${i}`, dia: `2026-11-${20 + i}`,
    titulo: "IMI", valor: 50, estimado: true, feito: false, tipo: "imi", senhorio: null }));
  const tarefas = tarefasDoInicio(snap, prazos, false);
  assert.match(tarefas[0].titulo, /Enviar lembrete a João Silva/);
  assert.equal(tarefas.length, 3, "o Início mostra no máximo 3 linhas");
  assert.equal(tarefas[1].estimado, true);
  assert.equal(tarefasDoInicio(E.ensaio().snap, [], false).length, 0);
  assert.ok(tarefasDoInicio(E.ensaio().snap, [], true, true).length > 0, "fila só para admin, na lista inteira");
  assert.match(tarefasDoInicio(E.ensaio().snap, [], true, true)[0].href, /^https:\/\/.+portaldasfinancas/,
    "a tarefa liga diretamente à sua ação principal");
  assert.equal(tarefasDoInicio(E.ensaio().snap, [], true).length, 0, "a fila do admin fica em /tarefas");
}

function verificarLimiteDeCartas() {
  const { raw } = E.ensaio(true);
  for (const [i, rent] of [100, 300, 200, 700, 600].entries()) {
    const id = `devedor${i}`;
    raw.properties.push({ ...raw.properties[0], id });
    raw.contracts.push({ ...raw.contracts[0], id, property_id: id, tenant_name: `Pessoa ${rent}`, rent });
    raw.payments.push(...raw.payments.filter((p) => p.contract_id === "c1")
      .map((p) => ({ ...p, id: `${id}:${p.id}`, contract_id: id, amount: rent })));
  }
  const snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
  const prazos = [20, 21, 22].map((dia) => ({ id: `prazo${dia}`, dia: `2026-11-${dia}`,
    titulo: "IMI", valor: 50, estimado: true, feito: false, tipo: "imi", senhorio: null }));
  const tarefas = tarefasDoInicio(snap, prazos, false);
  assert.deepEqual(tarefas.map((t) => t.titulo), ["Enviar lembrete a Pessoa 700",
    "Enviar lembrete a Pessoa 600", "Mais 4 cartas por enviar"]);
  assert.equal(tarefas[2].href, "/cartas");
  assert.equal(tarefasDoInicio(snap, prazos, false, true).filter((t) => t.id.startsWith("carta:")).length, 6);
}

async function verificarPaginas() {
  const inicio = require("../../app/(app)/page.tsx").default;
  E.contexto = E.ensaio(true);
  let html = renderToStaticMarkup(await inicio());
  assert.match(html, /1 inquilino/);
  assert.match(html, /Em atraso/);
  assert.match(html, /Este mês: 1 de 2 pagaram/);
  assert.match(html, /Leitura de recibos por configurar/);
  assert.match(html, />500\s*<span class="money-minor/, "total em atraso no Início");
  assert.match(html, /inquilinos\/i[0-9a-z]+"/, "a linha leva à ficha do inquilino");
  assert.match(html, />out</, "o mês em atraso em pílula");
  assert.match(html, /Quanto entra/);
  assert.doesNotMatch(html, /Sem dívida|Quanto vale/, "sem valor conhecido não se mostra");
  assert.ok(html.indexOf("João Silva") < html.indexOf("Este mês"), "quem deve vem primeiro");
  assert.doesNotMatch(html, /Oportunidades|FluxoMensal|Ver quem deve/);
  E.contexto = E.ensaio();
  html = renderToStaticMarkup(await inicio());
  assert.match(html, /Tudo em dia/);
  assert.doesNotMatch(html, /Em atraso/);
  E.contexto = E.ensaio(false, true);
  assert.match(renderToStaticMarkup(await inicio()), /class="vazio"/);
}

async function verificarFonteParada() {
  E.contexto = E.ensaio();
  const raw = E.contexto.raw;
  raw.landlords = [{ id: "avo", name: "Miguel" }, { id: "outro", name: "António" }];
  raw.payments = raw.payments.filter((p) => p.contract_id !== "c1" || p.ref_month <= "2026-07-01");
  raw.paymentsRecentes = raw.payments;
  raw.receiptsRecentes = [
    { contract_id: "c1", landlord_id: "avo", issue_date: "2026-07-02", ref_month: "2026-07-01", amount: 500 },
    { contract_id: "c2", landlord_id: "outro", issue_date: "2026-11-05", ref_month: "2026-11-01", amount: 500 },
  ];
  E.contexto.snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
  const inicio = require("../../app/(app)/page.tsx").default;
  const html = renderToStaticMarkup(await inicio());
  assert.match(html.replaceAll("<!-- -->", ""), /Herança do avô: sem recibos desde ago 2026\. Os meses desde então não entram nesta conta \(1 fração\)/);
  assert.match(html, /rendas#sem-informacao/);
  assert.match(html, /Este mês: 1 de 1 pagaram/, "a fonte parada fica fora da barra do mês");
}

/** Total (700) diferente de qualquer linha, renda ou soma de rendas (100, 200, 500, 600). */
async function verificarTotais() {
  E.contexto = E.ensaio(true);
  const raw = E.contexto.raw;
  raw.properties.push({ ...raw.properties[0], id: "p3" });
  raw.contracts.push({ ...raw.contracts[0], id: "c3", property_id: "p3", tenant_name: "Rui Teste", rent: 100 });
  raw.payments.push(...raw.payments.filter((p) => p.contract_id === "c1" && p.ref_month < "2026-09-01")
    .map((p) => ({ ...p, id: `c3:${p.id}`, contract_id: "c3", amount: 100 })));
  E.contexto.snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
  const limpo = async (pagina) => renderToStaticMarkup(await require(pagina).default()).replaceAll("<!-- -->", "");
  const inicio = await limpo("../../app/(app)/page.tsx");
  assert.match(inicio, />700\s*<span class="money-minor/, "o total em atraso");
  assert.ok(inicio.indexOf("João Silva") < inicio.indexOf("Rui Teste"), "do maior para o menor");
  assert.match(inicio, /A vigiar[\s\S]*Rui Teste chega aos 3 meses/);
}

function verificarSemana() {
  const { SemanaInicio } = require("./semana.tsx");
  const g = (n, total, nomes) => ({ inquilinos: n, total, pessoas: nomes.map((nome, i) => ({ chave: `nome:${i}`, nome, valor: 1 })) });
  const vazia = renderToStaticMarkup(React.createElement(SemanaInicio, { semana: { pagaram: g(0, 0, []), atraso: g(0, 0, []), vazia: true } }));
  assert.match(vazia, /Sem novidades nos últimos 7 dias/);
  const html = renderToStaticMarkup(React.createElement(SemanaInicio, { semana: {
    pagaram: g(5, 1500, ["ANA COSTA", "BRUNO DIAS", "CARLA REIS", "DUARTE LIMA", "EVA SOUSA"]),
    atraso: g(1, 300, ["FILIPE NUNES"]), vazia: false } }));
  assert.match(html, /Pagaram/);
  assert.match(html, /Passaram a atraso/);
  assert.match(html, /e mais 2/, "só três nomes e o resto contado");
  assert.match(html, /1 inquilino</, "singular");
  assert.match(html, /grid-cols-2/, "dois cartões lado a lado");
  assert.doesNotMatch(html, /<a /, "sem ligações pequenas: as fichas estão na lista de prédios");
}

verificarSemana();
verificarTarefas();
verificarLimiteDeCartas();
verificarPaginas().then(verificarFonteParada).then(verificarTotais)
  .then(() => console.log("OK: Início, totais, quem deve, fontes, cartas sugeridas, limite de 3 linhas, últimos 7 dias e vazios (SSR sintético)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
