const assert = require("node:assert/strict");
const { renderToStaticMarkup } = require("react-dom/server");
const React = require("react");
const E = require("../ensaio.cjs");
const { pendentesDoMais } = require("./pendentes.ts");
const { prazosDoInicio, tarefasDoInicio } = require("../inicio/tarefas.ts");
const { senhoriosSemMorada } = require("../senhorios/morada.ts");
const { Menu, MenuComPendentes } = require("./menu.tsx");
const { Ajuda } = require("../ajuda.tsx");
const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");

const html = (el) => renderToStaticMarkup(el);

function contas() {
  const { snap, raw } = E.ensaio(true);
  const admin = pendentesDoMais(snap, raw, true, 4);
  assert.equal(admin["/tarefas"].n, tarefasDoInicio(snap, prazosDoInicio(snap, raw), true, true).length, "o mesmo número das Tarefas");
  assert.deepEqual(admin["/cartas"], { n: 1, unidade: "por enviar" });
  assert.deepEqual(admin["/contratos"], { n: 2, unidade: "sem prazo" });
  assert.deepEqual(admin["/controlo"], { n: 4, unidade: "por ver" });
  assert.equal(admin["/arquivo"], undefined);
  const viewer = pendentesDoMais(snap, raw, false, 4);
  for (const href of ["/controlo", "/senhorios", "/saude"]) assert.equal(viewer[href], undefined, `${href} é só de admin`);
  const vazia = E.ensaio(false, true);
  assert.deepEqual(Object.keys(pendentesDoMais(vazia.snap, vazia.raw, true, 0)), ["/tarefas"], "sem casas só ficam as datas dos impostos");
}

/** Marcar a carta como feita tira-a do número. */
function feito() {
  const { snap, raw } = E.ensaio(true);
  const { cobrancas } = require("../../lib/portfolio/cobrar.ts");
  const subject = cobrancas(snap)[0].cartas[0].chaveFeito;
  const depois = { ...raw, insightState: [{ kind: "prazo", subject, dismissed_at: "2026-11-12T10:00:00Z" }] };
  assert.equal(pendentesDoMais(buildSnapshot(depois, new Date("2026-11-13T12:00:00Z")), depois, true, 0)["/cartas"], undefined);
}

function moradas() {
  const pessoa = (id, address) => ({ id, name: `Pessoa ${id}`, nif: null, notes: null, address });
  const donos = [{ landlord_id: "a" }, { landlord_id: "b" }, { landlord_id: "b" }, { landlord_id: "c" }];
  assert.deepEqual(senhoriosSemMorada([pessoa("a", "Rua X"), pessoa("b", " "), pessoa("c", null), pessoa("d", null)], donos)
    .map((l) => l.id), ["b", "c"], "só quem tem frações");
}

async function menu() {
  const nu = html(React.createElement(Menu, { role: "admin" }));
  assert.doesNotMatch(nu, /Histórico mensal|carteira|por fazer/);
  for (const nome of ["Tarefas", "Contratos", "Documentos", "Cartas", "Controlo", "Senhorios", "Saúde dos dados", "Administração"]) assert.match(nu, new RegExp(`>${nome}<`));
  assert.doesNotMatch(html(React.createElement(Menu, { role: "viewer" })), /Controlo|Senhorios|Saúde/);
  E.contexto = E.ensaio(true);
  const cheio = html(await MenuComPendentes({ role: "viewer" }));
  assert.match(cheio, /por enviar/);
  assert.doesNotMatch(cheio, /text-perda|bg-perda/, "laranja só para dívida");
  const original = console.error; console.error = () => {};
  E.contexto = { get snap() { throw new Error("sem ligação"); } };
  const falhou = html(await MenuComPendentes({ role: "viewer" }));
  console.error = original;
  assert.match(falhou, /Não foi possível contar/);
  assert.match(falhou, /href="\/tarefas"/, "o menu continua a funcionar");
}

function ajuda() {
  const h = html(React.createElement(Ajuda, { admin: true }));
  assert.match(h, /Por esclarecer/);
  assert.doesNotMatch(h, /istórico mensal|separador|Projeção|text-futuro|text-acao|—/);
  assert.doesNotMatch(html(React.createElement(Ajuda, { admin: false })), /\/saude/);
}

(async () => { contas(); feito(); moradas(); await menu(); ajuda(); console.log("OK: Mais, pendentes, moradas e Ajuda (dados sintéticos)."); })()
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
