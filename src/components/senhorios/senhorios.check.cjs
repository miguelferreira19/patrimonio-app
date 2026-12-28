const assert = require("node:assert/strict");
const Module = require("node:module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const E = require("../ensaio.cjs");

// O formulário traz server actions: aqui basta o botão.
const carregar = Module._load;
Module._load = function (nome, ...resto) {
  if (nome === "@/components/forms") {
    return { LandlordFormButton: ({ landlord }) =>
      React.createElement("button", null, landlord ? `Editar ${landlord.id}` : "Novo senhorio") };
  }
  return carregar.call(this, nome, ...resto);
};
let leituras = 0;
const carteira = Module._load;
Module._load = function (nome, ...resto) {
  const modulo = carteira.call(this, nome, ...resto);
  return nome !== "@/lib/portfolio" ? modulo
    : { ...modulo, getSnapshotComRaw: () => { leituras++; return modulo.getSnapshotComRaw(); } };
};

const { contasDosSenhorios } = require("./contas.ts");
const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");
const { estaVaga } = require("../../lib/portfolio/imoveis.ts");
const Pagina = require("../../app/(app)/senhorios/page.tsx").default;

const HOJE = "2026-12-28";
const pessoa = (id, address = "Rua do Ensaio 1") => ({ id, name: `Senhorio ${id}`, nif: null, notes: null, address, iban: null });
const casa = (id, status = "arrendado", extra = {}) => ({ id, name: `Casa ${id}`, status, typology: "T2", ...extra });
const dono = (property_id, landlord_id, quota = 100) => ({ property_id, landlord_id, quota });
const contrato = (id, property_id, rent, status = "ativo") => ({ id, property_id, tenant_name: "Inquilino", tenant_nif: null,
  pf_contract_no: null, start_date: "2025-01-01", end_date: null, rent, status, due_day: 1 });
const pago = (contract_id, amount, ref_month = "2026-03-01") => ({ id: `${contract_id}-${ref_month}-${amount}`, contract_id,
  ref_month, amount, received_date: ref_month, method: "transferencia", source: "recibo", notes: null });
const despesa = (amount, property_id, landlord_id = null, expense_date = "2026-05-01") => ({ id: `d${amount}${property_id}`,
  property_id, landlord_id, amount, expense_date, category: "outro", origem: "registada", description: null });

const montar = (dados) => ({ ...E.ensaio(false, true).raw, ...dados });
const ativos = (raw) => buildSnapshot(raw, new Date(`${HOJE}T12:00:00Z`)).ativos;
const contas = (dados) => { const raw = montar(dados); return contasDosSenhorios(raw, HOJE, ativos(raw)); };
const de = (c, id) => c.senhorios.find((s) => s.landlord.id === id);

function partilhada() {
  const c = contas({
    landlords: [pessoa("a"), pessoa("b")], properties: [casa("p1")],
    owners: [dono("p1", "a", 50), dono("p1", "b", 50)], contracts: [contrato("c1", "p1", 500)],
    payments: [pago("c1", 400), pago("c1", 999, "2025-12-01"), pago("c1", 999, "2027-01-01")],
    expenses: [despesa(100, "p1"), despesa(30, "p1", "a"), despesa(7, "p1", null, "2025-05-01"),
      despesa(20, null, "b"), despesa(5, null), despesa(9, "sem-titular")],
  });
  const [a, b] = [de(c, "a"), de(c, "b")];
  assert.deepEqual([a.recebido, a.despesas, a.liquido, a.rendaMensal, a.quota], [200, 80, 120, 500, 50]);
  assert.deepEqual([b.recebido, b.despesas, b.liquido, b.rendaMensal], [200, 70, 130, 500]);
  assert.deepEqual([c.familia.nFracoes, c.familia.rendaMensal, c.familia.recebido, c.familia.despesas, c.familia.liquido],
    [1, 500, 400, 150, 250], "a fração partilhada conta uma vez");
  assert.equal(c.semAtribuicao, 14, "sem fração nem senhorio, ou de fração sem titular");
  assert.equal(c.partilhadas, true);
}

function cessadoEVendida() {
  const c = contas({
    landlords: [pessoa("a"), pessoa("v")], properties: [casa("p1", "vago"), casa("p2", "vendido")],
    owners: [dono("p1", "a"), dono("p2", "v")],
    contracts: [contrato("c1", "p1", 500, "cessado"), contrato("c2", "p2", 300, "cessado")],
    payments: [pago("c1", 500), pago("c2", 300)],
  });
  assert.deepEqual([de(c, "a").recebido, de(c, "a").rendaMensal, de(c, "a").vagas], [500, 0, 1]);
  assert.deepEqual([de(c, "v").recebido, de(c, "v").nFracoes], [300, 0]);
  assert.deepEqual([c.familia.recebido, c.familia.nFracoes, c.nForaDoCorrente], [800, 1, 1]);
}

function estados() {
  const properties = [casa("p1"), casa("p2"), casa("p3", "vago"), casa("p4", "outro"), casa("t", "vago", { matriz_article: "1-R-2" })];
  const dados = { landlords: [pessoa("a")], properties, owners: properties.map((p) => dono(p.id, "a")),
    contracts: [contrato("c1", "p1", 500)] };
  const a = de(contas(dados), "a");
  assert.deepEqual([a.nFracoes, a.arrendadas, a.vagas, a.outras], [4, 2, 1, 1], "ocupada sem contrato não é vaga");
  assert.equal(a.vagas, ativos(montar(dados)).filter(estaVaga).length);
}

function somas() {
  const c = contas({
    landlords: [pessoa("a")], properties: [casa("p1")], owners: [dono("p1", "a")], contracts: [contrato("c1", "p1", 1)],
    payments: Array.from({ length: 1200 }, (_, i) => ({ ...pago("c1", 1), id: `x${i}` })),
    expenses: [despesa(0.1, "p1"), despesa(0.2, "p1")],
  });
  assert.equal(de(c, "a").recebido, 1200);
  assert.deepEqual([de(c, "a").despesas, de(c, "a").liquido], [0.3, 1199.7]);
}

function ordemEMorada() {
  const c = contas({
    landlords: [pessoa("sem"), pessoa("pouco", " "), pessoa("muito")], properties: [casa("p1"), casa("p2")],
    owners: [dono("p1", "pouco"), dono("p2", "muito")], contracts: [contrato("c1", "p1", 100), contrato("c2", "p2", 900)],
  });
  assert.deepEqual(c.senhorios.map((s) => s.landlord.id), ["muito", "pouco", "sem"]);
  assert.deepEqual(c.semMorada.map((l) => l.id), ["pouco"]);
  assert.equal(de(c, "pouco").semMorada, true);
}

function contexto(admin, dados) {
  const raw = montar(dados);
  return { admin, raw, snap: buildSnapshot(raw, new Date(`${HOJE}T12:00:00Z`)) };
}

async function ecra() {
  E.contexto = contexto(false, {});
  await assert.rejects(Pagina(), (e) => String(e.digest).startsWith("NEXT_REDIRECT"));
  assert.equal(leituras, 0, "não-admin não lê a carteira");

  const iban = "PT50000201231234567890154";
  E.contexto = contexto(true, {
    landlords: [{ ...pessoa("a"), iban }, pessoa("b", null), { ...pessoa("v"), name: "MARTA DE ENSAIO" }, pessoa("z")],
    properties: [casa("p1"), casa("p2", "vago"), casa("p3", "vendido")],
    owners: [dono("p1", "a", 50), dono("p1", "b", 50), dono("p2", "a"), dono("p3", "v")],
    contracts: [contrato("c1", "p1", 500), contrato("c3", "p3", 300, "cessado")],
    payments: [pago("c1", 400), pago("c3", 321)], expenses: [despesa(5, null)],
  });
  const h = renderToStaticMarkup(await Pagina()).replace(/\s/g, " ");
  assert.doesNotMatch(h, /perda|futuro|—|<table/);
  for (const id of ["a", "b", "v", "z"]) assert.match(h, new RegExp(`id="senhorio-${id}"`));
  assert.match(h, /2 frações, 1 vaga/);
  assert.match(h, /Falta a morada de 1 senhorio\. As cartas saem sem remetente\./);
  assert.match(h, /PT50 •••• •••• 0154/);
  assert.ok(!h.includes(iban));
  assert.match(h, /Novo senhorio/);
  assert.match(h, /Marta de Ensaio/);
  assert.doesNotMatch(h, /MARTA DE ENSAIO/);
  assert.match(h, />Quota média</);
  assert.match(h, />Quota</);
  assert.match(h, /321/, "o que a vendida recebeu aparece no senhorio");
  assert.match(h, /já sem retenção/);
  assert.match(h, /sem titular conhecido/);

  E.contexto = contexto(true, { landlords: [pessoa("a")], properties: [casa("p1")], owners: [dono("p1", "a")] });
  const vazio = renderToStaticMarkup(await Pagina());
  assert.match(vazio, /Sem recebimentos este ano/);
  assert.doesNotMatch(vazio, /Falta a morada|0\s*€|>0</);
}

(async () => {
  partilhada(); cessadoEVendida(); estados(); somas(); ordemEMorada(); await ecra();
  console.log("OK: Senhorios, contas e ecrã (dados sintéticos).");
})().catch((erro) => { console.error(erro); process.exitCode = 1; });
