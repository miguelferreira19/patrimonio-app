const assert = require("node:assert/strict");
const { renderToStaticMarkup } = require("react-dom/server");
const E = require("../ensaio.cjs");
const { seccoesDeRendas, correspondeAoNome } = require("./seccoes.ts");
const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");

const rendas = async () => renderToStaticMarkup(await require("../../app/(app)/rendas/page.tsx").default())
  .replaceAll("<!-- -->", "");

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

async function verificarPagina() {
  E.contexto = E.ensaio(true);
  let html = await rendas();
  assert.match(html, />500\s*<span class="money-minor/, "o mesmo total em atraso do Início");
  assert.match(html, /Em atraso[\s\S]*João Silva[\s\S]*Em dia[\s\S]*Maria/);
  assert.match(html, /por mês/);
  assert.match(html, /href="#em-atraso"[\s\S]*href="#em-dia"/);
  assert.match(html, />500\s*<span class="money-minor[\s\S]*\/mês/);
  assert.doesNotMatch(html, /Extrato mês a mês|registar=1|A vigiar|Escolhe o inquilino/);
  E.contexto = E.ensaio();
  E.contexto.admin = true;
  html = await rendas();
  assert.match(html, /Extrato mês a mês/);
  E.contexto = E.ensaio(false, true);
  assert.match(await rendas(), /vazio/);
}

async function verificarFonteParada() {
  E.contexto = E.ensaio();
  const raw = E.contexto.raw;
  raw.payments = raw.payments.filter((p) => p.contract_id !== "c1" || p.ref_month <= "2026-07-01");
  raw.paymentsRecentes = raw.payments;
  raw.landlords = [{ id: "avo", name: "Miguel" }, { id: "outro", name: "António" }];
  raw.receiptsRecentes = [["c1", "avo", "2026-07-02"], ["c2", "outro", "2026-11-05"]].map(([contract_id, landlord_id, issue_date]) =>
    ({ contract_id, landlord_id, issue_date, ref_month: `${issue_date.slice(0, 7)}-01`, amount: 500 }));
  E.contexto.snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
  assert.match(await rendas(), /ainda não nos deram os recibos/);
}

verificarSeccoes();
verificarPagina().then(verificarFonteParada)
  .then(() => console.log("OK: Rendas, secções, pesquisa, total em atraso e fonte parada (SSR sintético)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
