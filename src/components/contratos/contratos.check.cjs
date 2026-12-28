// /contratos (n.º 42) e a ficha do inquilino (n.os 3, 18, 31, 37). Dados sintéticos.
const assert = require("node:assert/strict");
const Module = require("node:module");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const E = require("../ensaio.cjs");

let docs = [], erroNoArquivo = false;
const marcador = (texto) => () => React.createElement("button", null, texto);
const carregar = Module._load;
Module._load = function (nome, parent, main) {
  if (nome === "@/components/inquilino/partilhar") return { Partilhar: ({ titulo, texto }) =>
    React.createElement("button", { title: `${titulo}\n${texto}` }, "Partilhar") };
  if (nome === "next/navigation") return {
    redirect: (url) => { throw Object.assign(new Error("redirect"), { url }); },
    notFound: () => { throw new Error("notFound"); }, useRouter: () => ({ refresh() {} }) };
  if (nome === "@/components/forms") return { ContractFormButton: marcador("Editar contrato"),
    RentUpdateButton: marcador("Atualizar renda"), EndContractButton: marcador("Terminar contrato") };
  if (nome === "@/components/gestao/forms") return { TermsForm: marcador("Confirmar prazos"), PaymentForm: () => null };
  if (nome === "@/components/documentos/lista") return { lerArquivo: async () => ({ erro: erroNoArquivo, docs }) };
  if (nome === "@/lib/supabase/server") return { createClient: async () => ({}) };
  return carregar.call(this, nome, parent, main);
};

const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");
const { contratosSemPrazo } = require("../../lib/portfolio/contagens.ts");
const { rotaDoInquilino } = require("../../lib/portfolio/inquilinos.ts");
const limpo = (html) => html.replaceAll("<!-- -->", "");

function cenario(admin) {
  const base = E.ensaio(true);
  const [joao, maria] = base.raw.contracts;
  Object.assign(joao, { tenant_nif: "123456789", pf_contract_no: "555" });
  Object.assign(maria, { term_kind: "sem_termo" });
  base.raw.properties[0].matriz_article = "1-U-1-A";
  const extra = (id, over) => ({ ...joao, id, tenant_nif: null, pf_contract_no: null, ...over });
  base.raw.contracts.push(
    extra("c0", { tenant_name: "BRUNO ENSAIO", status: "cessado", start_date: "2020-01-01", end_date: "2024-12-31" }),
    // Dois ativos na mesma fração: "prazos por confirmar" conta só o que a carteira usa.
    extra("c3", { tenant_name: "Ana Ensaio", start_date: "2019-01-01", term_kind: "prazo_certo", expected_end_date: null }));
  base.raw.rentUpdates.push({ id: "u", contract_id: "c0", effective_date: "2022-01-01", old_rent: 400, new_rent: 450, reason: "novo_contrato" });
  return E.contexto = { ...base, admin, snap: buildSnapshot(base.raw, new Date("2026-11-13T12:00:00Z")) };
}

async function lista() {
  const pagina = require("../../app/(app)/contratos/page.tsx").default;
  const ver = async (sp) => limpo(renderToStaticMarkup(await pagina({ searchParams: Promise.resolve(sp) })));
  const { snap } = cenario(false);
  const linhas = (html) => (html.match(/href="\/inquilinos\/[^"]+#contrato-/g) ?? []).length;
  const contagem = (html, rotulo) => Number(html.match(new RegExp(`>${rotulo}<span[^>]*>(\\d+)<`))[1]);
  const todos = await ver({ estado: "todos" });
  for (const [estado, rotulo] of [["ativo", "Ativos"], ["desconhecido", "Prazos por confirmar"], ["cessado", "Cessados"], ["todos", "Todos"]]) {
    const html = await ver({ estado });
    assert.equal(linhas(html), contagem(html, rotulo), `${rotulo}: o número é o das linhas`);
  }
  assert.equal(contagem(todos, "Prazos por confirmar"), contratosSemPrazo(snap).total);
  assert.equal(contagem(todos, "Todos"), 4);
  assert.equal(contagem(todos, "Cessados"), 1);
  assert.match(todos, /cessou a 31\/12\/2024/);
  assert.match(todos, /sem termo/);
  assert.match(todos, /prazo por confirmar/);
  assert.equal(await ver({ estado: "xpto" }), await ver({}), "valor desconhecido é Ativos");
  assert.doesNotMatch(todos, /type="search"|<input|<select|\/api\/agenda|Próximos prazos|123456789/);
  await assert.rejects(ver({ id: "c0" }), (e) => e.url === `${rotaDoInquilino("nome:bruno ensaio")}#contrato-c0`);
  assert.match(await ver({ id: "não-existe" }), /<h1[^>]*>Contratos/);
}

async function ficha() {
  const pagina = require("../../app/(app)/inquilinos/[chave]/page.tsx").default;
  const ver = async (chave, contrato) => limpo(renderToStaticMarkup(await pagina({
    params: Promise.resolve({ chave: rotaDoInquilino(chave).split("/").pop() }),
    searchParams: Promise.resolve({ contrato }) })));
  cenario(false);
  docs = [{ escopo: "1-U-1-A", nome: "contrato_555.pdf", url: "https://ensaio/assinado" }];
  const viewer = await ver("nif:123456789");
  assert.match(viewer, /Últimos 12 meses[\s\S]*Recebido \(líquido\)[\s\S]*pagos? · 1 em atraso/);
  assert.match(viewer, />Partilhar</);
  assert.match(viewer, /<a href="https:\/\/ensaio\/assinado" target="_blank" rel="noopener noreferrer"[^>]*>Abrir contrato/);
  assert.match(viewer, /<details id="contrato-c1"/);
  assert.match(viewer, /href="\/rendas\/c1"/);
  assert.doesNotMatch(viewer, /Editar contrato|Atualizar renda|Terminar contrato|Confirmar prazos/);
  erroNoArquivo = true;
  const semArquivo = await ver("nif:123456789");
  assert.match(semArquivo, /Arquivo indisponível/);
  assert.doesNotMatch(semArquivo, /Sem contrato no arquivo/);
  erroNoArquivo = false;
  docs = [];
  assert.match(await ver("nif:123456789"), /href="\/arquivo\?fracao=p1"[\s\S]*Sem contrato no arquivo/);

  cenario(true);
  assert.match(await ver("nif:123456789"), /Editar contrato[\s\S]*Atualizar renda[\s\S]*Terminar contrato[\s\S]*Confirmar prazos/);
  const cessado = await ver("nome:bruno ensaio");
  assert.match(cessado, /<details id="contrato-c0"[\s\S]*31\/12\/2024[\s\S]*01\/01\/2022/);
  assert.match(cessado, /Editar contrato/);
  assert.doesNotMatch(cessado, /Terminar contrato|Abrir contrato|Últimos 12 meses/);

  assert.match(cessado, /Bruno Ensaio/);
  assert.match(cessado, /Contrato cessado/);
  assert.doesNotMatch(cessado, /Sem informação, |cartas\/oposicao/);
  assert.match(cessado, /arquivo\?fracao=/, "os documentos de quem já saiu");
  // Corrigir o nome ou o NIF muda a chave: o contrato que ficou no endereço acha a ficha.
  assert.match(await ver("nif:999999990", "c1"), /<details id="contrato-c1"[\s\S]*cartas\/oposicao\/c1/);
  await assert.rejects(ver("nome:ninguem", "nao-existe"));
  assert.doesNotMatch(cessado.replace(/<details[\s\S]*/, ""), /BRUNO/, "o nome partilhado é o do cabeçalho");

  // Cessado há pouco: fica o total, sem doze quadrados vazios.
  const saiu = cenario(false);
  saiu.raw.payments.push({ ...saiu.raw.payments[0], id: "c0-mar", contract_id: "c0", ref_month: "2026-03-01", amount: 450 });
  saiu.snap = buildSnapshot(saiu.raw, new Date("2026-11-13T12:00:00Z"));
  const recente = await ver("nome:bruno ensaio");
  assert.match(recente, /Recebido \(líquido\)[\s\S]*450/);
  assert.doesNotMatch(recente, /role="img"/);

  // N.º 3: um mês sem recibo com meses pagos depois diz-se por extenso, sem laranja.
  const base = cenario(false);
  base.raw.paymentsRecentes = base.raw.payments = base.raw.payments.filter((p) => !(p.contract_id === "c1" && p.ref_month === "2026-03-01"));
  base.raw.payments.push({ ...base.raw.payments[0], id: "out", contract_id: "c1", ref_month: "2026-10-01" });
  base.snap = buildSnapshot(base.raw, new Date("2026-11-13T12:00:00Z"));
  const esclarecer = await ver("nif:123456789");
  assert.match(esclarecer, /<p>Por esclarecer: mar 2026/);
  assert.match(esclarecer, /Sem recibo, mas há meses pagos depois\. Não conta para a dívida\./);
}

(async () => {
  await lista();
  await ficha();
  console.log("OK: contratos (contagens, redirect, sem pesquisa) e ficha (12 meses, arquivo, papéis, cessados).");
})().catch((erro) => { console.error(erro); process.exit(1); });
