const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const original = Module._load;
const raiz = process.cwd();
let contexto;
Module._load = function (nome, parent, main) {
  if (nome === "@/components/graficos/barras-mes") return { BarrasMes: () => null };
  if (nome === "next/link") return ({ children, ...props }) => React.createElement("a", props, children);
  if (nome === "@/lib/data") return { getSession: async () => ({ isAdmin: contexto.admin, isGestor: contexto.gestor, supabase: {} }) };
  if (nome === "@/lib/portfolio") return { getSnapshotComRaw: async () => contexto, getSnapshot: async () => contexto.snap };
  if (nome === "@/lib/portfolio/recolha-load") return { carregarCorridasDaRecolha: async () => [] };
  return original.call(this, nome.startsWith("@/") ? path.join(raiz, "src", nome.slice(2)) : nome, parent, main);
};
for (const extensao of [".ts", ".tsx"]) require.extensions[extensao] = (modulo, ficheiro) => {
  const compilado = ts.transpileModule(fs.readFileSync(ficheiro, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }, fileName: ficheiro,
  });
  modulo._compile(compilado.outputText, ficheiro);
};
const { seccoesDeRendas, correspondeAoNome } = require("../rendas/seccoes.ts");
const { tarefasDoInicio } = require("./tarefas.ts");
const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");

function ensaio(atraso = false, vazio = false) {
  const contract = { id: "c1", property_id: "p1", tenant_name: "JOÃO SILVA", tenant_nif: null,
    pf_contract_no: null, start_date: "2025-01-01", end_date: null, rent: 500, status: "ativo", due_day: 1 };
  const pagos = Array.from({ length: 13 }, (_, i) => {
    const data = new Date(Date.UTC(2025, 10 + i, 1)).toISOString().slice(0, 10);
    return { id: data, contract_id: "c1", ref_month: data, amount: 500, received_date: data,
      method: "transferencia", source: "recibo", notes: null };
  }).filter((p) => !atraso || p.ref_month < "2026-10-01");
  const ancora = { ...contract, id: "c2", property_id: "p2", tenant_name: "Maria" };
  const todos = [...pagos, ...Array.from({ length: 13 }, (_, i) => ({ ...pagos[0],
    id: `ancora${i}`, contract_id: "c2", ref_month: new Date(Date.UTC(2025, 10 + i, 1)).toISOString().slice(0, 10),
  }))];
  const raw = { properties: vazio ? [] : ["p1", "p2"].map((id) => ({ id, name: "Rua do Ensaio", status: "arrendado", typology: "T2" })),
    contracts: vazio ? [] : [contract, ancora], payments: vazio ? [] : todos, paymentsRecentes: vazio ? [] : todos,
    receiptsRecentes: [], receiptsThisMonth: [], landlords: [], owners: [], expenses: [], benchmarks: [],
    rentUpdates: [], coefficients: [], insightState: [], orphanReceipts: 0, historicoCarregado: true };
  return { raw, snap: buildSnapshot(raw, new Date("2026-11-13T12:00:00Z")), admin: false, gestor: true,
    fontes: { eventos: [], movimentos: [], recibos: [] } };
}

function verificarSeccoes() {
  const linhas = [
    { chave: "a", nome: "João Silva", estado: "em_atraso" },
    { chave: "b", nome: "Maria", estado: "por_receber" },
    { chave: "c", nome: "Ana", estado: "paga" },
    { chave: "d", nome: "Zé", estado: "sem_informacao" },
  ];
  const seccoes = seccoesDeRendas(linhas);
  assert.deepEqual(seccoes.map((s) => s.titulo), ["Em atraso", "Em dia", "Sem informação"]);
  assert.deepEqual(seccoes[1].linhas.map((l) => l.chave), ["c", "b"], "Em dia por ordem alfabética (Ana, Maria)");
  assert.deepEqual(seccoesDeRendas(linhas.slice(0, 1)).map((s) => s.id), ["em-atraso"], "as secções vazias saem");
  assert.ok(correspondeAoNome("João Silva", "  JOAO sil  "));
  assert.ok(!correspondeAoNome("João Silva", "Maria"));
}

function verificarTarefas() {
  const { snap } = ensaio(true);
  assert.equal(snap.arrears.rows.find((r) => r.contractId === "c1").debt, 500, "dívida sintética de um mês");
  const prazos = Array.from({ length: 4 }, (_, i) => ({ id: `prazo${i}`, dia: `2026-11-${20 + i}`,
    titulo: "IMI", valor: 50, estimado: true, feito: false, tipo: "imi", senhorio: null }));
  const tarefas = tarefasDoInicio(snap, prazos, false);
  assert.match(tarefas[0].titulo, /Enviar lembrete a João Silva/);
  assert.equal(tarefas.length, 3, "o Início mostra no máximo 3 linhas");
  assert.equal(tarefas[1].estimado, true);
  assert.equal(tarefasDoInicio(ensaio().snap, [], false).length, 0);
  assert.ok(tarefasDoInicio(ensaio().snap, [], true, true).length > 0, "fila só para admin, na lista inteira");
  assert.match(tarefasDoInicio(ensaio().snap, [], true, true)[0].href, /^https:\/\/.+portaldasfinancas/,
    "a tarefa liga diretamente à sua ação principal");
  assert.equal(tarefasDoInicio(ensaio().snap, [], true).length, 0, "a fila do admin fica em /tarefas");
}

function verificarLimiteDeCartas() {
  const { raw } = ensaio(true);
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
  const rendas = require("../../app/(app)/rendas/page.tsx").default;
  contexto = ensaio(true);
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
  html = renderToStaticMarkup(await rendas());
  assert.match(html, />500\s*<span class="money-minor/, "o mesmo total em atraso em Rendas");
  assert.match(html, /Em atraso[\s\S]*João Silva[\s\S]*Em dia[\s\S]*Maria/);
  assert.doesNotMatch(html, /Extrato mês a mês|registar=1|A vigiar|Escolhe o inquilino/);
  contexto = ensaio();
  html = renderToStaticMarkup(await inicio());
  assert.match(html, /Tudo em dia/);
  assert.doesNotMatch(html, /Em atraso/);
  contexto.admin = true;
  html = renderToStaticMarkup(await rendas());
  assert.match(html, /Extrato mês a mês/);
  contexto = ensaio(false, true);
  assert.match(renderToStaticMarkup(await inicio()), /class="vazio"/);
  assert.match(renderToStaticMarkup(await rendas()), /vazio/);
}

async function verificarFonteParada() {
  contexto = ensaio();
  const raw = contexto.raw;
  raw.landlords = [{ id: "avo", name: "Miguel" }, { id: "outro", name: "António" }];
  raw.payments = raw.payments.filter((p) => p.contract_id !== "c1" || p.ref_month <= "2026-07-01");
  raw.paymentsRecentes = raw.payments;
  raw.receiptsRecentes = [
    { contract_id: "c1", landlord_id: "avo", issue_date: "2026-07-02", ref_month: "2026-07-01", amount: 500 },
    { contract_id: "c2", landlord_id: "outro", issue_date: "2026-11-05", ref_month: "2026-11-01", amount: 500 },
  ];
  contexto.snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
  const inicio = require("../../app/(app)/page.tsx").default;
  const html = renderToStaticMarkup(await inicio());
  assert.match(html.replaceAll("<!-- -->", ""), /Não conta 1 fração da herança do avô: sem recibos desde ago 2026/);
  assert.match(html, /rendas#sem-informacao/);
  assert.match(html, /Este mês: 1 de 1 pagaram/, "a fonte parada fica fora da barra do mês");
}

/** Total (700) diferente de qualquer linha, renda ou soma de rendas (100, 200, 500, 600). */
async function verificarTotais() {
  contexto = ensaio(true);
  const raw = contexto.raw;
  raw.properties.push({ ...raw.properties[0], id: "p3" });
  raw.contracts.push({ ...raw.contracts[0], id: "c3", property_id: "p3", tenant_name: "Rui Teste", rent: 100 });
  raw.payments.push(...raw.payments.filter((p) => p.contract_id === "c1" && p.ref_month < "2026-09-01")
    .map((p) => ({ ...p, id: `c3:${p.id}`, contract_id: "c3", amount: 100 })));
  contexto.snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
  const limpo = async (pagina) => renderToStaticMarkup(await require(pagina).default()).replaceAll("<!-- -->", "");
  const inicio = await limpo("../../app/(app)/page.tsx");
  const rendas = await limpo("../../app/(app)/rendas/page.tsx");
  for (const html of [inicio, rendas]) assert.match(html, />700\s*<span class="money-minor/, "o mesmo total em atraso");
  assert.ok(inicio.indexOf("João Silva") < inicio.indexOf("Rui Teste"), "do maior para o menor");
  assert.match(inicio, /A vigiar[\s\S]*Rui Teste chega aos 3 meses/);
  assert.match(rendas, /por mês/);
  assert.match(rendas, /href="#em-atraso"[\s\S]*href="#em-dia"/);
  assert.match(rendas, />500\s*<span class="money-minor[\s\S]*\/mês/);
  contexto = ensaio();
  contexto.raw.payments = contexto.raw.payments.filter((p) => p.contract_id !== "c1" || p.ref_month <= "2026-07-01");
  contexto.raw.paymentsRecentes = contexto.raw.payments;
  contexto.raw.landlords = [{ id: "avo", name: "Miguel" }, { id: "outro", name: "António" }];
  contexto.raw.receiptsRecentes = [["c1", "avo", "2026-07-02"], ["c2", "outro", "2026-11-05"]].map(([contract_id, landlord_id, issue_date]) =>
    ({ contract_id, landlord_id, issue_date, ref_month: `${issue_date.slice(0, 7)}-01`, amount: 500 }));
  contexto.snap = buildSnapshot(contexto.raw, new Date("2026-11-13T12:00:00Z"));
  assert.match(await limpo("../../app/(app)/rendas/page.tsx"), /ainda não nos deram os recibos/);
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

verificarSeccoes();
verificarSemana();
verificarTarefas();
verificarLimiteDeCartas();
verificarPaginas().then(verificarFonteParada).then(verificarTotais)
  .then(() => console.log("OK: Início e Rendas, totais, quem deve, fontes, secções, pesquisa, cartas sugeridas, limite de 3 linhas, últimos 7 dias e vazios (SSR sintético)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
