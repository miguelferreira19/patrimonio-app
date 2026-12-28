const assert = require("node:assert/strict");
const Module = require("node:module");
const { renderToStaticMarkup } = require("react-dom/server");
const React = require("react");
const E = require("../ensaio.cjs");

// O ensaio não finge o router nem as ações de servidor: aqui basta que existam.
const carregar = Module._load;
Module._load = function (nome, ...resto) {
  if (nome === "next/navigation") return { ...carregar.call(this, nome, ...resto), useRouter: () => ({ refresh() {} }) };
  if (nome === "@/lib/actions/gestao") return { previewReceiptLinks: async () => ({}), applyReceiptLinks: async () => ({}) };
  if (nome === "@/lib/portfolio/gestao-load") return { getOrphanReceipts: async () => E.contexto.recibos };
  return carregar.call(this, nome, ...resto);
};

const { ocorrenciasDaCarteira, porResolver } = require("./dados.ts");
const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");
const Saude = require("../../app/(app)/saude/page.tsx").default;
const Recibos = require("../../app/(app)/saude/recibos/page.tsx").default;
const { Plano } = require("./plano.tsx");

const html = (el) => renderToStaticMarkup(el);
const pagina = async (gravidade) => html(await Saude({ searchParams: Promise.resolve({ gravidade }) }));
const limpo = (h) => assert.doesNotMatch(h, /(text|bg|border|ring)-(perda|atencao|red|amber)/, "laranja só para dívida");
const vezes = (h, texto) => h.split(texto).length - 1;

/** Casas sem ficha, inquilinos sem NIF, uma renda a zero e sete recibos sem contrato. */
function comProblemas() {
  const { raw } = E.ensaio(true);
  const contracts = raw.contracts.map((c) => (c.id === "c2" ? { ...c, rent: 0 } : c));
  const novo = { ...raw, contracts, orphanReceipts: 7 };
  return { raw: novo, snap: buildSnapshot(novo, new Date("2026-11-13T12:00:00Z")), admin: true };
}

async function ecra() {
  E.contexto = comProblemas();
  const ocorrencias = ocorrenciasDaCarteira(E.contexto.snap);
  const n = porResolver(ocorrencias);
  assert.ok(n >= 2 && ocorrencias.length > n, "o ensaio tem erros, avisos e fichas por completar");
  const h = await pagina();
  assert.match(h, new RegExp(`>${n}</div>`), "o número do topo é o porResolver");
  assert.match(h, />Por resolver</);
  assert.match(h, /Saúde dos dados<\/h1>/);
  assert.match(h, />7 recibos</, "uma só ocorrência fica em linha, sem abrir");
  assert.match(h, /href="\/saude\/recibos"/);
  assert.match(h, />Erro</);
  assert.match(h, />Aviso</);
  assert.doesNotMatch(h, /Falta o NIF/, "o que é só a completar fica de fora por defeito");
  limpo(h);

  assert.equal(await pagina("disparate"), h, "valor desconhecido cai no defeito");
  const erros = await pagina("erro");
  assert.match(erros, /href="\/saude\?gravidade=erro" aria-current="page"/);
  assert.doesNotMatch(erros, /7 recibos/);
  assert.match(await pagina("aviso"), /7 recibos/);
  const info = await pagina("info");
  assert.equal(vezes(info, "Falta o NIF"), 1, "o detalhe comum aparece uma só vez");
  assert.match(info, /<details/);
  assert.match(info, />A completar, 2 /);
  limpo(info);

  const vazia = E.ensaio(false, true);
  E.contexto = { ...vazia, admin: true };
  const nada = await pagina();
  assert.match(nada, /Nada por resolver/);
  assert.doesNotMatch(nada, /<details/);
}

async function recibos() {
  const { snap, raw } = E.ensaio(true);
  const recibo = { id: "r1", contract_id: null, property_id: null, landlord_id: null, source: "portal",
    receipt_number: "9/1", pf_contract_no: "9", ref_month: "2026-07-01", issue_date: "2026-07-08", amount: 500 };
  E.contexto = { snap, raw, admin: true, recibos: [recibo] };
  const h = html(await Recibos());
  assert.match(h, /jul 2026/);
  assert.doesNotMatch(h.replace(/(value|datetime)="[^"]*"/gi, ""), /2026-07/, "meses com monthLabel");
  assert.match(h, /href="\/saude"[^>]*>Saúde dos dados/);
  assert.match(h, /João Silva/);
  assert.match(h, /Contrato de destino/);
  limpo(h);
  const item = { receipt_id: "r1", contract_id: "c1", number: "9/1", month: "2026-07-01", amount: 500,
    source: "portal", tenant: "JOÃO SILVA", warnings: ["Montante diferente da renda."] };
  const plano = html(React.createElement(Plano, { plan: [item], note: "ab", onNote() {}, busy: false, onApply() {}, onBack() {} }));
  assert.match(plano, /Rever 1 associação</);
  assert.match(plano, /jul 2026/);
  assert.match(plano, /Montante diferente/);
  assert.match(plano, /Motivo e evidência/);
  assert.match(plano, /disabled=""[^>]*>Confirmar associações/, "motivo com menos de 3 letras não confirma");
  limpo(plano);
  E.contexto = { snap, raw, admin: true, recibos: [] };
  assert.match(html(await Recibos()), /Todos os recibos têm contrato/);
}

async function autorizacao() {
  E.contexto = { admin: false, get snap() { throw new Error("leu"); }, get raw() { throw new Error("leu"); },
    get recibos() { throw new Error("leu"); } };
  for (const abrir of [() => pagina(), () => Recibos()]) {
    await assert.rejects(abrir, (e) => String(e.digest).startsWith("NEXT_REDIRECT"));
  }
}

(async () => { await ecra(); await recibos(); await autorizacao(); console.log("OK: Saúde dos dados e recibos sem contrato (dados sintéticos)."); })()
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
