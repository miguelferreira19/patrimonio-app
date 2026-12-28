const assert = require("node:assert/strict");
const { renderToStaticMarkup } = require("react-dom/server");
const E = require("../ensaio.cjs");
const { seccoesDeRendas } = require("./seccoes.ts");
const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");

const rendas = async () => renderToStaticMarkup(await require("../../app/(app)/rendas/page.tsx").default())
  .replaceAll("<!-- -->", "");
/** O texto visível, sem marcação; os euros ficam "500 €". */
const texto = (html) => html.replace(/<span class="money-minor[^>]*>([^<]*)<\/span>/g, "$1")
  .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const legenda = (html, id) => texto([...html.matchAll(new RegExp(`<a [^>]*href="#${id}"[^>]*>[\\s\\S]*?</a>`, "g"))]
  .map((m) => m[0]).filter((a) => !a.includes("aria-hidden=\"true\" tabindex")).join(""));

function verificarSeccoes() {
  const linhas = [
    { chave: "a", nome: "Ana Silva", estado: "em_atraso", valorEmAtraso: 900, rendaMensal: 300 },
    { chave: "b", nome: "Maria", estado: "por_receber", valorEmAtraso: 0, rendaMensal: 400 },
    { chave: "c", nome: "Bruno", estado: "paga", valorEmAtraso: 0, rendaMensal: 100 },
    { chave: "d", nome: "Zé", estado: "sem_informacao", valorEmAtraso: 0, rendaMensal: 250 },
  ];
  const seccoes = seccoesDeRendas(linhas);
  assert.deepEqual(seccoes.map((s) => s.titulo), ["Em atraso", "Em dia", "Sem informação"]);
  assert.deepEqual(seccoes.map((s) => [s.linhas.length, s.valor]), [[1, 900], [2, 500], [1, 250]]);
  assert.deepEqual(seccoes[1].linhas.map((l) => l.chave), ["c", "b"], "Em dia por ordem alfabética");
  assert.deepEqual(seccoesDeRendas(linhas.slice(0, 1)).map((s) => s.id), ["em-atraso"], "as secções vazias saem");
}

async function verificarPagina() {
  E.contexto = E.ensaio(true);
  let html = await rendas();
  assert.match(html, />500\s*<span class="money-minor/, "o mesmo total em atraso do Início");
  assert.match(html, /Em atraso[\s\S]*João Silva[\s\S]*Em dia[\s\S]*Maria/);
  assert.doesNotMatch(html, /Pesquisar|type="search"|<input/);
  assert.equal(legenda(html, "em-atraso"), "Em atraso · 1 · 500 €");
  assert.equal(legenda(html, "em-dia"), "Em dia · 1 · 500 € por mês");
  assert.match(texto(html), /Em atraso 1 500 €[\s\S]*Em dia 1 500 € por mês/, "cabeçalhos com os mesmos valores");
  assert.equal((html.match(/style="flex-grow:1"/g) ?? []).length, 2, "a barra é por contagem");
  assert.doesNotMatch(html, /Extrato mês a mês|registar=1|A vigiar/);
  E.contexto = E.ensaio();
  E.contexto.admin = true;
  html = await rendas();
  assert.match(html, /Extrato mês a mês/);
  E.contexto = E.ensaio(false, true);
  assert.match(await rendas(), /vazio[\s\S]*Ainda não há rendas/);
}

/** O c1 (João) deixou de ter recibos em julho; a fonte dele está parada. `devia`: já devia junho. */
function pararFonte(devia = false) {
  E.contexto = E.ensaio();
  const raw = E.contexto.raw;
  const ultimo = devia ? "2026-05-01" : "2026-07-01";
  raw.payments = raw.payments.filter((p) => p.contract_id !== "c1" || p.ref_month <= ultimo);
  raw.paymentsRecentes = raw.payments;
  raw.landlords = [{ id: "avo", name: "Ana" }, { id: "outro", name: "Bruno" }];
  raw.receiptsRecentes = [["c1", "avo", "2026-07-02"], ["c2", "outro", "2026-11-05"]].map(([contract_id, landlord_id, issue_date]) =>
    ({ contract_id, landlord_id, issue_date, ref_month: `${issue_date.slice(0, 7)}-01`, amount: 500 }));
  E.contexto.snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
}

async function verificarFonteParada() {
  pararFonte();
  let html = await rendas();
  assert.match(html, /ainda não nos deram os recibos/);
  assert.match(html, /Não quer dizer que não pagaram/);
  assert.match(texto(html), /pago até jul 2026/);
  assert.match(texto(html), /4 meses por saber: ago a nov/);
  assert.match(html, /border-dashed/);
  assert.doesNotMatch(html, /text-perda|bg-perda/, "sem informação não é dívida");
  assert.doesNotMatch(texto(html), /já deviam|já devia/);
  pararFonte(true);
  assert.match(texto(await rendas()), /Sem recibos novos das Finanças: 1\. Já deviam antes\./, "a nota não se perde sem o grupo");
  E.contexto.raw.contracts.push({ ...E.contexto.raw.contracts[0], id: "c3", property_id: "p3", tenant_name: "Carla" });
  E.contexto.raw.properties.push({ id: "p3", name: "Rua do Ensaio", status: "arrendado", typology: "T1" });
  E.contexto.raw.receiptsRecentes.push({ contract_id: "c3", landlord_id: "avo", issue_date: "2026-07-02",
    ref_month: "2026-07-01", amount: 500 });
  E.contexto.raw.payments.push(...E.contexto.raw.payments.filter((p) => p.contract_id === "c2")
    .map((p) => ({ ...p, id: `c3${p.id}`, contract_id: "c3" })).filter((p) => p.ref_month <= "2026-07-01"));
  E.contexto.snap = buildSnapshot(E.contexto.raw, new Date("2026-11-13T12:00:00Z"));
  assert.match(texto(await rendas()), /Mais 1 inquilino sem recibos está no grupo Em atraso, porque já devia antes\./);
}

verificarSeccoes();
verificarPagina().then(verificarFonteParada)
  .then(() => console.log("OK: Rendas, barra por contagem, legenda, meses por saber e fonte parada (SSR sintético)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
