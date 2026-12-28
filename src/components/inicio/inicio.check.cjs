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
    titulo: "IMI", valor: 50, estimado: true, pagamento: true, feito: false, tipo: "imi", senhorio: null }));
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
    titulo: "IMI", valor: 50, estimado: true, pagamento: true, feito: false, tipo: "imi", senhorio: null }));
  const tarefas = tarefasDoInicio(snap, prazos, false);
  assert.deepEqual(tarefas.map((t) => t.titulo), ["Enviar cartas de cobrança a 6 inquilinos", "IMI", "IMI"],
    "a cobrança é uma linha só e deixa ver os prazos");
  assert.equal(tarefas[0].href, "/cartas");
  assert.equal(tarefas[0].sub, "6 lembretes");
  const todas = tarefasDoInicio(snap, prazos, false, true);
  assert.equal(todas.filter((t) => t.grupo === "cobrar").length, 6, "nas Tarefas, uma por devedor");
  assert.ok(todas.filter((t) => t.grupo === "cobrar").every((t) => t.dia === null && t.valor > 0));
  const dias = todas.filter((t) => t.grupo === "prazos").map((t) => t.dia);
  assert.deepEqual(dias, [...dias].sort(), "por data limite");
}

/** Dois contratos do mesmo inquilino, um deles com a carta já enviada: só se pede a outra. */
function verificarDoisContratos() {
  const { cobrancas } = require("../../lib/portfolio/cobrar.ts");
  const { raw } = E.ensaio(true), hoje = new Date("2026-11-13T12:00:00Z");
  raw.properties.push({ ...raw.properties[0], id: "p9" });
  raw.contracts.push({ ...raw.contracts[0], id: "c9", property_id: "p9", rent: 200 });
  raw.payments.push(...raw.payments.filter((p) => p.contract_id === "c1" && p.ref_month < "2026-06-01")
    .map((p) => ({ ...p, id: `c9:${p.id}`, contract_id: "c9", amount: 200 })));
  const antes = buildSnapshot(raw, hoje), [devedor] = cobrancas(antes);
  assert.deepEqual(devedor.cartas.map((c) => c.tipo).sort(), ["interpelacao", "lembrete"]);
  assert.match(tarefasDoInicio(antes, [], false, true)[0].titulo, /Enviar interpelação/);
  const feita = devedor.cartas.find((c) => c.tipo === "interpelacao").chaveFeito;
  const [t] = tarefasDoInicio(buildSnapshot({ ...raw, insightState: marcar(feita) }, hoje), [], false, true);
  assert.deepEqual([t.titulo, t.sub, t.valor], ["Enviar lembrete a João Silva", "1 mês em atraso", 500]);
}

/** Nada em dívida, mas com uma fonte parada: não se diz "Tudo em dia". */
function verificarSemDivida() {
  const { QuemDeveInicio } = require("./resumo.tsx");
  const q = { total: 0, inquilinos: 0, predios: [], emDia: 0, pagos: 1, contratos: 1, faltam: [], semRecibos: [] };
  const ver = (over) => renderToStaticMarkup(React.createElement(QuemDeveInicio, { q: { ...q, ...over }, hoje: "2026-11-13" }));
  assert.match(ver({}), /Tudo em dia/);
  const parada = ver({ semRecibos: [{ id: "h", nome: "herança do avô", desde: "2026-08-01" }] });
  assert.match(parada, /Nada em atraso/); assert.match(parada, /Sem contar herança do avô, sem recibos desde ago 2026/);
}

const limpo = (html) => html.replaceAll("<!-- -->", "");
const marcar = (...chaves) => chaves.map((subject) => ({ kind: "prazo", subject, dismissed_at: "2026-11-13T09:00:00Z", snoozed_until: null }));

/** N.º 4: marcar no Calendário (a chave do prazo) tira do Início e das Tarefas. */
async function verificarFeito() {
  const { carregar } = require("../carregar.cjs");
  const { calendarioDaCarteira } = require("../../lib/portfolio/calendario.ts");
  const { cobrancas } = require("../../lib/portfolio/cobrar.ts");
  const inicio = require("../../app/(app)/page.tsx").default, paginaTarefas = require("../../app/(app)/tarefas/page.tsx").default;
  const montar = (insightState) => {
    const c = E.ensaio(true);
    Object.assign(c.raw, { insightState, landlords: [{ id: "s1", name: "Ana Senhoria" }],
      coefficients: [2026, 2027].map((year) => ({ id: String(year), year, coefficient: 1.02 })),
      expenses: [{ id: "e1", property_id: null, landlord_id: "s1", category: "imi", amount: 300, expense_date: "2025-05-31", origem: "registada" }] });
    c.snap = buildSnapshot(c.raw, new Date("2026-11-13T12:00:00Z"));
    E.contexto = c;
    return c;
  };
  const ver = async () => ({ inicio: limpo(renderToStaticMarkup(await inicio())), tarefas: limpo(renderToStaticMarkup(await paginaTarefas())) });
  const calendario = async (c) => limpo(renderToStaticMarkup(await carregar("src/components/calendario/calendario.tsx", {
    "@/lib/portfolio/financas-load": { carregarCalendario: async () => ({ hoje: c.snap.hoje, prazos: calendarioDaCarteira(c.snap, c.raw) }) },
    "@/components/botao-feito": { BotaoFeito: () => null },
  }).default({ isAdmin: true })));

  const antes = montar([]), a = await ver();
  const prazos = calendarioDaCarteira(antes.snap, antes.raw);
  const imi = prazos.find((p) => p.tipo === "imi" && p.dia === "2026-11-30"), subidas = prazos.filter((p) => p.tipo === "renda");
  assert.ok(imi && subidas.length === 2, "o ensaio tem um IMI e duas cartas de subida");
  for (const html of [a.inicio, a.tarefas]) {
    assert.match(html, /30 nov/); assert.match(html, /Enviar 2 cartas de subida de renda/); assert.match(html, /Enviar lembrete a João Silva/);
  }
  assert.doesNotMatch(await calendario(antes), />Feito</);

  const uma = montar(marcar(subidas[0].id)), b = await ver();
  for (const html of [b.inicio, b.tarefas]) assert.match(html, /Enviar carta de subida de renda a /, "sobra uma");
  assert.ok(uma);
  const tudo = montar(marcar(imi.id, ...subidas.map((p) => p.id), ...cobrancas(antes.snap).flatMap((d) => d.cartas.map((c) => c.chaveFeito))));
  const d = await ver();
  for (const html of [d.inicio, d.tarefas]) assert.doesNotMatch(html, /30 nov|cartas? de subida|Enviar lembrete/);
  assert.match(await calendario(tudo), />Feito</, "no Calendário continua, marcado");
}

async function verificarPaginas() {
  const inicio = require("../../app/(app)/page.tsx").default;
  E.contexto = E.ensaio(true);
  let html = renderToStaticMarkup(await inicio());
  assert.match(html, /1 inquilino/);
  assert.match(html, /Em atraso/);
  assert.match(html, /Este mês: 1 de 2 pagaram/);
  assert.equal(limpo(html).split("Ver quem falta").length, 2, "tocar abre quem falta");
  const [, falta] = html.split("Ver quem falta");
  assert.match(falta.slice(0, falta.indexOf("</details>")), /João Silva/);
  assert.doesNotMatch(falta.slice(0, falta.indexOf("</details>")), /Maria|text-perda/, "quem pagou não está, e não é dívida");
  assert.ok(html.indexOf("A fazer") < html.indexOf("Este mês"), "a seguir a quem deve");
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
  assert.match(limpo(html), /Herança do avô: sem recibos desde ago 2026[\s\S]*1 inquilino sem informação\. Esses meses não contam como dívida/);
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
  assert.equal(vazia, "", "sem novidades não ocupa espaço");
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
verificarDoisContratos();
verificarSemDivida();
verificarPaginas().then(verificarFeito).then(verificarFonteParada).then(verificarTotais)
  .then(() => console.log("OK: Início, totais, quem deve, fontes, cartas sugeridas, limite de 3 linhas, feito em todo o lado, últimos 7 dias e vazios (SSR sintético)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
