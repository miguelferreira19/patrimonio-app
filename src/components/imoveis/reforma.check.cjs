// SSR e consultas simuladas: não abre sessão, rede nem ficheiros de dados pessoais.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const raiz = process.cwd();
const original = Module._load;
let contexto;
let mapa;
const botao = (nome) => (props) => React.createElement("button", { "data-form": nome }, props.label || nome);
Module._load = function (nome, parent, main) {
  if (nome === "next/link") return ({ children, ...props }) => React.createElement("a", props, children);
  if (nome === "next/navigation") return {
    notFound: () => { throw new Error("404"); },
  };
  if (nome === "@/lib/data") return { getSession: async () => contexto.sessao };
  if (nome === "@/lib/portfolio") return {
    getSnapshot: async () => contexto.snap,
    getSnapshotComRaw: async () => ({ ...contexto, today: new Date("2026-11-13T12:00:00Z") }),
  };
  if (nome === "@/lib/portfolio/load") return { fetchGeoOptions: async () => [] };
  if (nome === "@/components/forms") return Object.fromEntries(["PropertyFormButton"].map((n) => [n, botao(n)]));
  if (nome === "@/components/graficos/mapa-areas") return { MapaDeAreas: (props) => { mapa = props; return null; } };
  return original.call(this, nome.startsWith("@/") ? path.join(raiz, "src", nome.slice(2)) : nome, parent, main);
};
for (const extensao of [".ts", ".tsx"]) require.extensions[extensao] = (modulo, ficheiro) => {
  const resultado = ts.transpileModule(fs.readFileSync(ficheiro, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    fileName: ficheiro,
  });
  modulo._compile(resultado.outputText, ficheiro);
};

const propriedade = (id, nome, artigo, status = "arrendado") => ({
  id, name: nome, matriz_article: artigo, status, address: null, postal_code: null,
  municipality: null, parish: null, dicofre: null, typology: "T2", area_m2: 60,
  vpt: 50000, vpt_year: 2025, notes: null,
});
const contrato = (id, property_id) => ({
  id, property_id, tenant_name: "PESSOA DE TESTE", tenant_nif: null, pf_contract_no: null,
  start_date: "2026-01-01", end_date: null, rent: 400, due_day: 1, status: "ativo",
  notes: null, term_kind: "sem_termo",
});
function preparar(admin = false, vazio = false, over = {}) {
  const raw = {
    properties: vazio ? [] : [propriedade("p", "Zulu", "123456-U-10-A"), propriedade("v", "Vaga", "123456-U-20-A", "vago"), propriedade("a", "Alfa", "123456-U-30-A")],
    contracts: vazio ? [] : [contrato("c", "p"), contrato("cc", "a")],
    owners: [], landlords: [], benchmarks: [], expenses: [], rentUpdates: [], coefficients: [],
    payments: vazio ? [] : [{ contract_id: "c", ref_month: "2026-10-01", amount: 400, received_date: null }, { contract_id: "cc", ref_month: "2026-10-01", amount: 400, received_date: null }],
    paymentsRecentes: [], receiptsRecentes: [], receiptsThisMonth: [],
    insightState: [], historicoCarregado: true, orphanReceipts: 0, ...over,
  };
  const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");
  const snap = buildSnapshot(raw, new Date("2026-11-13T12:00:00Z"));
  contexto = { raw, snap, sessao: { supabase: {}, isAdmin: admin, isGestor: admin, user: { id: "sintetico" } } };
}

async function pagina(caminho, props) {
  return renderToStaticMarkup(await require(path.join(raiz, "src/app/(app)", caminho, "page.tsx")).default(props));
}
const semParametros = { params: Promise.resolve({}), searchParams: Promise.resolve({}) };
const com = (searchParams) => ({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) });
const area = (id) => mapa.vistas[0].areas.find((a) => a.id === id);
/** Os nomes dos prédios, pela ordem da lista. */
const ordemDe = (html) => [...html.split(/\d+ prédios?<\/h2>/)[1].split("Terrenos</h2>")[0].matchAll(/href="\/imoveis\/([^"]+)"/g)].map((m) => m[1]);
const texto = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const predioDe = (chave) => ({ params: Promise.resolve({ chave }), searchParams: Promise.resolve({}) });

async function verificarImoveis() {
  preparar();
  const todos = await pagina("imoveis", semParametros), t = texto(todos);
  assert.match(todos, /3 prédios · 3 frações<\/p>/);
  assert.match(todos, /data-largo="true"/, "pede a moldura larga");
  assert.match(t, /As casas valem cerca de 150[\s\S]*estimativa · rendimento bruto de 6,4 ?% por ano/, "n.º 5: sobre o total");
  assert.match(t, /Rendimento só das arrendadas: 9,6 ?% por ano/, "n.º 5: o outro diz o que é");
  assert.deepEqual(ordemDe(todos), ["123456-U-20", "123456-U-30", "123456-U-10"], "a vaga primeiro");
  assert.match(t, /1 vaga 50 000 € nas Finanças/); assert.match(t, /em dia 50 000 € nas Finanças 400 €\/mês/);
  assert.match(todos, /href="\/imoveis\?f=vagas"[^>]*>Vagas<span[^>]*>1</);
  assert.doesNotMatch(todos, /f=atraso|f=baratas|f=atualizavel/, "filtros sem nada não aparecem");
  assert.doesNotMatch(todos, /\/carteira|Histórico mensal/, "n.º 43");
  assert.equal(await pagina("imoveis", com({ ordem: "xpto", f: "atraso" })), todos, "ordem inválida e filtro vazio caem no normal");
  assert.deepEqual(ordemDe(await pagina("imoveis", com({ ordem: "nome" }))), ["123456-U-30", "123456-U-20", "123456-U-10"]);
  const vagas = await pagina("imoveis", com({ f: "vagas", ordem: "renda" }));
  assert.deepEqual(ordemDe(vagas), ["123456-U-20"]);
  assert.match(vagas, /href="\/imoveis\?f=vagas&(?:amp;)?ordem=nome"/, "ordenar mantém o filtro");
  assert.match(vagas, /href="\/imoveis\?ordem=renda"[^>]*>Todos/, "filtrar mantém a ordem");
  assert.match(texto(await pagina("imoveis", com({ ordem: "renda" }))), /em dia 400 €\/mês 50 000 € nas Finanças/, "o número da ordem vem à cabeça");
  const { medidaDoPredio } = require("./cartao-predio.tsx");
  const vago = { renda: 0, valor: { valor: 200000, rendimento: null } };
  assert.deepEqual(["renda", "rendimento", "valor", "estado"].map((o) => medidaDoPredio(vago, o)), [0, 0, 200000, 200000], "a barra não mistura renda e valor");
  assert.deepEqual(mapa.vistas.map((v) => v.rotulo), ["Valor"], "n.º 27: uma só fila de botões");
  assert.equal(area("123456-U-10").valor, 50000);
  assert.equal(area("123456-U-10").tom, "tinta");
  assert.equal(area("123456-U-20").tom, "neutro", "todo vazio");
  assert.equal(area("123456-U-10").href, "/imoveis/123456-U-10");
  assert.match(area("123456-U-10").detalhe, /^1 fração · renda 400\s€ por mês · rende 9,6\s?% por ano$/);
  assert.doesNotMatch(todos, /data-form/, "criar fração é só do admin");
  preparar(true);
  assert.match(await pagina("imoveis", semParametros), /data-form="PropertyFormButton"/);
  preparar(false, true);
  assert.match(await pagina("imoveis", semParametros), /class="vazio/);
}

const pagamento = (contract_id, ref_month) => ({ contract_id, ref_month, amount: 400, received_date: null });

async function verificarPredio() {
  // Quatro frações no mesmo prédio: em dia, em atraso, vaga e arrendada sem contrato.
  preparar(false, false, {
    properties: ["A", "B", "C", "D"].map((f) => propriedade(f, "Rua do Ensaio, 5", `123456-U-10-${f}`, f === "C" ? "vago" : "arrendado")),
    contracts: [contrato("ca", "A"), { ...contrato("cb", "B"), tenant_name: "PRIMEIRA PESSOA DO MEIO INVENTADA" },
      { ...contrato("velho", "C"), status: "cessado", rent: 350, end_date: "2026-05-31" }],
    payments: [pagamento("ca", "2026-10-01"), pagamento("cb", "2026-08-01"), pagamento("velho", "2026-05-01")],
  });
  const html = await pagina("imoveis/[chave]", predioDe("123456-U-10")), t = texto(html);
  const titulos = [...html.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map((m) => m[1]);
  assert.deepEqual(titulos, ["Em atraso", "Vagas", "Arrendadas, sem contrato na app", "Em dia"], "n.º 29: quem deve primeiro");
  assert.match(t, /Primeira Inventada · renda 400 €\/mês 800 €/, "nome curto, renda e dívida");
  assert.match(html, />set</); assert.match(html, />out</);
  assert.match(t, /desde jun\S* (?:de )?2026 · podia render 350 €\/mês/i);
  assert.equal(t.match(/Valor das Finanças/g).length, 1, "a origem do valor diz-se uma vez");
  assert.doesNotMatch(t, /Vale cerca de|Problemas|Vaga /);
  assert.match(html, /\/inquilinos\/i[0-9a-z]+"/, "com contrato vai à ficha do inquilino");
  assert.match(html, /href="\/fracoes\/C"/); assert.match(html, /‹ Imóveis/);
  const lista = await pagina("imoveis", com({ f: "atraso" }));
  assert.match(texto(lista), /Em atraso 1 Vagas 1/);
  assert.match(texto(lista), /Ensaio 5 1 em atraso · 1 vaga · sem contrato na app/, "n.º 46: nome curto");
  await assert.rejects(pagina("imoveis/[chave]", predioDe("inexistente")), /404/);
}

async function verificarContratosSobrepostos() {
  preparar(false, false, { contracts: [{ ...contrato("antigo", "p"), tenant_name: "ANTIGA INVENTADA" }, { ...contrato("novo", "p"), start_date: "2026-06-01", tenant_name: "NOVA IMAGINADA" }, contrato("cc", "a")],
    payments: [pagamento("antigo", "2026-08-01"), pagamento("novo", "2026-10-01"), pagamento("cc", "2026-10-01")] });
  const html = await pagina("imoveis/[chave]", predioDe("123456-U-10"));
  assert.match(html, />Em atraso<\/h2>/, "a dívida do topo tem a sua fração");
  assert.doesNotMatch(html, />Em dia<\/h2>/);
  assert.match(texto(html), /Antiga Inventada · renda 400 €\/mês 800 €/, "a dívida fica no nome de quem deve");
  assert.doesNotMatch(html, /Nova Imaginada/);
  assert.match(html, />set</); assert.match(html, />out</);
}

async function verificarFimEFonteParada() {
  preparar(false, false, { contracts: [{ ...contrato("c", "p"), end_date: "2027-01-31" }, contrato("cc", "a")] });
  assert.match(await pagina("imoveis/[chave]", predioDe("123456-U-10")), /Contrato termina em jan/);
  preparar(false, false, { landlords: [{ id: "l", name: "Senhorio de teste" }],
    receiptsRecentes: [{ contract_id: "c", ref_month: "2026-07-01", issue_date: "2026-07-02", landlord_id: "l", amount: 400 }],
  });
  const parada = await pagina("imoveis/[chave]", predioDe("123456-U-10"));
  assert.match(texto(parada), /Sem informação Sem recibos na app desde/);
  assert.doesNotMatch(parada, />Em dia<|>Em atraso</);
}

async function verificarValorEVazias() {
  const benchmarks = [{ level: "concelho", dicofre: "1823", period: "2025", rent_median_m2: 12, sale_median_m2: 2000 }];
  const casa = { ...propriedade("p", "Cara", "123456-U-10-A"), dicofre: "182341" };
  preparar(false, false, { benchmarks, contracts: [contrato("c", "p"), contrato("g", "gar")],
    payments: ["c", "g"].map((id) => pagamento(id, "2026-10-01")), properties: [
    casa,
    { ...propriedade("gar", "Garagem funda", "123456-U-40-A"), typology: "garagem", vpt: 500000 },
    propriedade("sem", "Sem contrato", "123456-U-50-A"),
    propriedade("r", "Leira", "123456-R-7", "vago"),
    { ...propriedade("gv", "Box", "123456-U-60-A", "vago"), typology: "garagem" },
  ] });
  const lista = await pagina("imoveis", semParametros), t = texto(lista);
  assert.match(t, /1 renda barata/); assert.match(t, /Renda barata 2/);
  assert.match(t, /arrendada, sem contrato na app/);
  assert.match(t, /e mais 1 garagem ou arrumo vago/);
  assert.match(t, /Terrenos[\s\S]*1 terreno /);
  assert.doesNotMatch(t.split("Casas vazias")[1].split("prédios")[0], /Leira/, "rústico não é casa vazia");
  assert.deepEqual(mapa.vistas[0].areas.map((a) => a.id), ["123456-U-10"], "só o que entra no total: sem terrenos, garagens nem casas sem preço");
  const { valorDaCarteira } = require("../../lib/portfolio/valor.ts");
  assert.ok(Math.abs(mapa.vistas[0].areas.reduce((s, a) => s + a.valor, 0) - valorDaCarteira(contexto.snap).valor) <= 1000, "o mapa soma o total");
  assert.equal(area("123456-U-10").tom, "futuro");
  const barata = texto(await pagina("imoveis/[chave]", predioDe("123456-U-10")));
  assert.match(barata, /renda 44 ?% abaixo[\s\S]*compara a renda com o preço de mercado/);
  const garagem = texto(await pagina("imoveis/[chave]", predioDe("123456-U-40")));
  assert.match(garagem, /renda barata/);
  assert.doesNotMatch(garagem, /abaixo|Abaixo/);
}

function verificarNomesEEstados() {
  const { nomesDosPredios, estadoDaFracao } = require("./modelo.ts");
  const p = (chave, nome, fracoes) => ({ chave, nome, tipo: "urbano", fracoes: fracoes.map((id) => ({ property: { id } })) });
  assert.deepEqual(nomesDosPredios([p("1", "Rua das Flores, 6", ["a", "b"]), p("2", "Travessa das Flores, 6", ["c", "d"]), p("3", "Rua Nova, 1", ["e"])],
    { e: "Nova 1" }), { 1: "Rua das Flores, 6", 2: "Travessa das Flores, 6", 3: "Nova 1" }, "nomes iguais ficam por inteiro");
  for (const [status, estado] of [["vago", "vaga"], ["arrendado", "ocupada"], ["outro", "uso_proprio"], ["terreno", "terreno"], ["vendido", "vendida"]]) {
    preparar(false, false, { properties: [propriedade("p", "Casa", "123456-U-10", status)], contracts: [], payments: [] });
    assert.equal(estadoDaFracao(contexto.snap.ativos[0], contexto.snap, new Map()), estado, status);
  }
}

async function main() {
  verificarNomesEEstados(); await verificarImoveis(); await verificarPredio(); await verificarContratosSobrepostos();
  await verificarFimEFonteParada(); await verificarValorEVazias();
  console.log("OK: Imóveis e prédio (filtros, ordem, nomes curtos, estados, valores) em SSR sintético.");
}
main().catch((erro) => { console.error(erro); process.exitCode = 1; });
