const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const original = Module._load;
Module._load = function (nome, parent, main) {
  if (nome === "next/link") return ({ children, ...props }) => React.createElement("a", props, children);
  return original.call(this, nome.startsWith("@/") ? path.join(__dirname, "../../", nome.slice(2)) : nome, parent, main);
};
for (const ext of [".ts", ".tsx"]) require.extensions[ext] = (modulo, ficheiro) => {
  const js = ts.transpileModule(fs.readFileSync(ficheiro, "utf8"), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  }, fileName: ficheiro }).outputText;
  modulo._compile(js, ficheiro);
};
const html = (componente, props) => renderToStaticMarkup(React.createElement(componente, props));
require("./dados.check.ts");
const { CabecalhoInquilino } = require("./cabecalho.tsx");
const { CartasInquilino } = require("./cartas.tsx");
const { FactosInquilino } = require("./factos.tsx");

const linha = (over) => ({ chave: "nome:ana", nome: "ANA", fracoes: ["1.º Esq."], estado: "paga", valorEmAtraso: 0,
  mesesEmAtraso: 0, desde: null, mesesEmFalta: [], ultimoMesPago: "2026-11-01", rendaMensal: 500, tira: [], ...over });
const predio = { chave: "123-U-1", nome: "Rua das Flores, 68" };

function estados() {
  const dia = html(CabecalhoInquilino, { linha: linha({}), predio, hoje: "2026-11-13" });
  assert.match(dia, /Em dia · último mês pago: nov 2026/);
  assert.match(dia, /href="\/imoveis\/123-U-1"/, "link de volta ao prédio");
  assert.match(dia, /‹ Rua das Flores, 68/);
  const atraso = html(CabecalhoInquilino, { hoje: "2026-11-13", predio, linha: linha({
    estado: "em_atraso", valorEmAtraso: 1300, mesesEmAtraso: 2, desde: "2026-10-01", mesesEmFalta: ["2026-10-01", "2026-11-01"] }) });
  assert.match(atraso, /Em atraso/);
  assert.match(atraso, />out<[\s\S]*>nov</);
  assert.match(atraso, /1\s?300/);
  assert.match(html(CabecalhoInquilino, { linha: linha({ estado: "sem_informacao" }), predio: null, hoje: "2026-11-13" }),
    /Sem informação · último mês pago/);
  assert.match(html(CabecalhoInquilino, { linha: linha({}), predio: null, hoje: "2026-11-13" }), /href="\/imoveis"/);
}

function cartas() {
  const atraso = (meses) => ({ contract: { id: "c1" }, property: { name: "1ESQ", matriz_article: "1-U-1-A" }, meses });
  const curta = html(CartasInquilino, { atrasos: [atraso(2)] });
  assert.match(curta, /\/cartas\/lembrete\/c1/);
  assert.match(curta, /\/cartas\/acordo\/c1/);
  assert.match(html(CartasInquilino, { atrasos: [atraso(3)] }), /\/cartas\/interpelacao\/c1/);
  assert.equal(html(CartasInquilino, { atrasos: [] }), "");
  const feita = html(CartasInquilino, { atrasos: [atraso(3)], cartas: [{ contratoId: "c1", tipoFeito: "resolucao", feitaEm: "2026-11-12" }] });
  assert.match(feita, /Gerada a 12\/11\/2026[\s\S]*\/cartas\/resolucao\/c1[\s\S]*aviso de resolução/);
}

function factos() {
  const contrato = { id: "c1", status: "ativo", pf_contract_no: "123" };
  const ficha = { desde: "2015-02-01", nif: "123456789", rendaMensal: 400, porNome: false,
    contratos: [{ contract: contrato, property: { id: "p", name: "1ESQ", matriz_article: "1-U-1-A" } }] };
  const resultado = html(FactosInquilino, { ficha, atualizacao: null, diaHabitual: 19 });
  assert.match(resultado, /fev 2015/);
  assert.doesNotMatch(resultado, /01\/02\/2015/);
  assert.match(resultado, /NIF[\s\S]*123456789/);
  assert.match(resultado, /Costuma pagar ao dia/);
  const arquivo = [{ id: "c1", fracaoId: "p", fracao: null, resultado: { tipo: "ver" } }];
  assert.match(html(FactosInquilino, { ficha, atualizacao: null, diaHabitual: null, arquivo }), /arquivo\?fracao=p"[^>]*>Ver documentos/);
  assert.doesNotMatch(html(FactosInquilino, { ficha: { ...ficha, nif: null }, atualizacao: null, diaHabitual: null }), /NIF/);

  const ativo = { property: ficha.contratos[0].property, activeContract: { id: "c1", rent: 300 }, titulares: [],
    mercado: { deviation: -0.4, benchmarkRentM2: 10, estimatedValue: null },
    rendaAtualizavel: { eligible: true, suggestedRent: 307, effectiveFrom: "2027-01-20" } };
  ativo.property.area_m2 = 50;
  const props = { ficha, atualizacao: null, diaHabitual: null, ativos: [ativo] };
  const admin = html(FactosInquilino, { ...props, isAdmin: true });
  assert.match(admin, /Mercado para esta área[\s\S]*500[\s\S]*40\s?% abaixo/);
  assert.match(admin, /Pode subir para[\s\S]*307[\s\S]*20\/01\/2027/);
  assert.match(admin, /href="\/carta\/c1"/);
  assert.doesNotMatch(html(FactosInquilino, props), /\/carta\//, "a carta é só para admin");
}

estados();
cartas();
factos();
console.log("OK: inquilino, estado de abertura, ligação ao prédio, cartas sugeridas e factos do contrato (dados sintéticos).");
