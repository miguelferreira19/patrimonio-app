// Extrato: totais, tabela e lista do telemóvel, e o mesmo estado das Rendas com a fonte parada.
const assert = require("node:assert/strict");
const Module = require("node:module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const E = require("../ensaio.cjs");

const anterior = Module._load;
Module._load = function (nome, parent, main) {
  const doExtrato = parent?.filename?.replaceAll("\\", "/").endsWith("portfolio/operacional.ts");
  if (doExtrato && nome === ".") return { getSnapshotComRaw: async () => ({ ...E.contexto, today: new Date(`${E.contexto.snap.hoje}T12:00:00Z`) }) };
  if (doExtrato && nome === "./gestao-load") return {
    getManagement: async () => ({ movements: [], allocations: [], confirmations: [], receiptLinks: [] }),
    getReceiptsInPeriod: async () => [],
  };
  return anterior.call(this, nome, parent, main);
};

const { operationalData } = require("../../lib/portfolio/operacional.ts");
const { linhasDeRendas } = require("../../lib/portfolio/rendas.ts");
const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");
const { OperationalTable, TotaisDoExtrato } = require("./operacional.tsx");

const html = (C, props) => renderToStaticMarkup(React.createElement(C, props)).replaceAll("<!-- -->", "");
const texto = (s) => s.replace(/<span class="money-minor[^>]*>([^<]*)<\/span>/g, "$1")
  .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

function carteiraParada() {
  E.contexto = E.ensaio();
  const raw = E.contexto.raw;
  raw.payments = raw.payments.filter((p) => p.contract_id !== "c1" || p.ref_month <= "2026-07-01");
  raw.paymentsRecentes = raw.payments;
  raw.landlords = [{ id: "avo", name: "Ana" }, { id: "outro", name: "Bruno" }];
  raw.receiptsRecentes = [["c1", "avo", "2026-07-02"], ["c2", "outro", "2026-11-05"]].map(([contract_id, landlord_id, issue_date]) =>
    ({ contract_id, landlord_id, issue_date, ref_month: `${issue_date.slice(0, 7)}-01`, amount: 500 }));
  E.contexto.snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
}

function linhaSintetica(id, status, over = {}) {
  return { share: 1, contract: { id, tenant_name: "BRUNO MIGUEL COSTA", status: "ativo" },
    property: { id: `p-${id}`, name: `Rua do Ensaio ${id}` },
    statement: { month: "2026-10-01", status, contracted: 500, recorded: 0, confirmed: 0, pending: 500,
      receiptState: "por_emitir", ...over } };
}
const dados = (rows) => ({ rows, scope: "inteiro", snap: { nomesCurtos: {} } });

function verificarTotais() {
  const so = texto(html(TotaisDoExtrato, { rows: [linhaSintetica("a", "pago", { recorded: 500, pending: 0 })] }));
  assert.match(so, /Recebido \(líquido\) 500,00 €/);
  assert.match(so, /Em atraso no período 0,00 €/);
  assert.doesNotMatch(so, /Por receber|Sem informação|Por esclarecer/);
  const todos = html(TotaisDoExtrato, { rows: ["atraso", "por_receber", "sem_info", "por_esclarecer"]
    .map((s, i) => linhaSintetica(s, s, { pending: 100 + i })) });
  assert.match(texto(todos), /Em atraso no período 100,00 € Por receber 101,00 € Sem informação 102,00 € Por esclarecer 103,00 €/);
  assert.equal((todos.match(/text-perda/g) ?? []).length, 1);
}

function verificarTabelaELista() {
  const rows = [linhaSintetica("a", "atraso", { pending: 120 }), linhaSintetica("b", "sem_info", { pending: 130 }),
    linhaSintetica("c", "pago", { recorded: 480, pending: 20 })];
  const s = html(OperationalTable, { data: dados(rows), q: {} });
  assert.doesNotMatch(s, /Desliza/);
  const [lista, tabela] = s.split("<table");
  assert.match(lista, /md:hidden/);
  assert.match(tabela, /Em atraso/);
  assert.equal((tabela.match(/whitespace-nowrap[^"]*text-perda/g) ?? []).length, 1, "só o atraso vai a laranja na tabela");
  assert.match(texto("<table" + tabela), /Sem informação 130,00 € sem recibo/);
  assert.doesNotMatch(texto("<table" + tabela), /(120|20),00 € sem recibo/);
  assert.equal((lista.match(/href="\/rendas\/a\?mes=2026-10/g) ?? []).length, 1);
  assert.match(texto(lista), /Rua do Ensaio a · out 2026 Bruno Costa 120,00 € Em atraso/);
  assert.match(texto(lista), /Rua do Ensaio c · out 2026 Bruno Costa 480,00 € Pago/);
  const vazio = html(OperationalTable, { data: dados([]), q: {} });
  assert.equal((vazio.match(/Nenhum registo/g) ?? []).length, 1);
  assert.doesNotMatch(vazio, /<table/);
}

async function mesmoEstadoQueAsRendas() {
  carteiraParada();
  const data = await operationalData({ de: "2026-11", contrato: "c1" });
  const linha = linhasDeRendas(E.contexto.snap).find((l) => l.nome === "João Silva");
  assert.equal(data.rows[0].statement.status, linha.tira.at(-1).estado);
  assert.equal(data.rows[0].statement.status, "sem_info");
  assert.equal(data.semInformacao("c1", "2026-11-01"), true);
  assert.equal(data.semInformacao("c2", "2026-11-01"), false);
}

verificarTotais();
verificarTabelaELista();
mesmoEstadoQueAsRendas()
  .then(() => console.log("OK: Extrato, totais, tabela, lista e o mesmo estado das Rendas (SSR sintético)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
