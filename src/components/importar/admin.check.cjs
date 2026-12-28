const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { carregar } = require("../carregar.cjs");

const html = (el) => renderToStaticMarkup(el).replaceAll("<!-- -->", "");
const acao = async () => ({ ok: true });
const mocks = {
  "next/navigation": {
    redirect: (url) => { throw new Error(`redirect:${url}`); },
    useRouter: () => ({ refresh: () => {} }),
  },
  "@/lib/actions/crud": new Proxy({}, { get: () => acao }),
  "@/lib/actions/import": { syncContractRents: acao },
  "@/lib/actions/importar": { preverImport: acao, aplicarImport: acao },
  "@/lib/actions/market": { refreshIne: acao, saveBenchmark: acao, deleteBenchmark: acao },
};

const fracao = (id, extra = {}) => ({ id, name: `Rua do Ensaio ${id}`, status: "arrendado", matriz_article: "1-U-1",
  area_m2: 80, typology: "T2", dicofre: "000000", vpt: 1000, ...extra });
const base = () => ({
  landlords: [{ id: "l1", name: "Pessoa Azul" }, { id: "l2", name: "Pessoa Verde" }],
  profiles: [{ id: "u1", email: "eu@exemplo.pt", display_name: "Eu", role: "admin" },
    { id: "u2", email: "outra@exemplo.pt", display_name: null, role: "viewer" }],
  properties: [fracao("p1", { area_m2: null, vpt: null }), fracao("p2"), fracao("p3", { status: "vendido", vpt: null })],
  ine: [{ period: "2025T4", source: "ine", level: "concelho", fetched_at: "2026-07-01T10:00:00Z" },
    { period: "2026T1", source: "ine", level: "freguesia", fetched_at: "2026-10-05T10:00:00Z" }],
  manual: [{ id: "b1", dicofre: "000001", parish_name: "Freguesia Ensaio", municipality: null, period: "2026T1",
    level: "freguesia", rent_median_m2: 9.5, sale_median_m2: null }],
  update_coefficients: [{ year: 2028, coefficient: 1.03 }],
  contagens: { properties: 3, contracts: 4, receipts: 5100 },
});

/** Supabase de mentira: cada pedido é uma promessa encadeável. */
function supabase(dados, leituras) {
  return { from: (tabela) => {
    leituras.push(tabela);
    let contar = false, ine = false, manual = false;
    const q = {
      select: (_, o) => { contar = !!o?.head; return q; },
      order: () => q,
      eq: (_, v) => { ine = v === "ine"; manual = v === "manual"; return q; },
      range: () => q,
      then: (ok, falha) => {
        const erro = dados.erro === tabela && contar ? { message: "" } : null;
        const r = contar ? { count: erro ? null : dados.contagens[tabela], error: erro }
          : { data: ine ? dados.ine : manual ? dados.manual : dados[tabela], error: null };
        return Promise.resolve(r).then(ok, falha);
      },
    };
    return q;
  } };
}

async function pagina(dados = base(), sessao = {}) {
  const leituras = [];
  const Pagina = carregar("src/app/(app)/admin/page.tsx", { ...mocks,
    "@/lib/data": { getSession: async () => ({ isAdmin: true, user: { id: "u1" }, supabase: supabase(dados, leituras), ...sessao }) },
  }).default;
  return { render: async () => html(await Pagina()), leituras };
}

async function autorizacao() {
  for (const sessao of [{ isAdmin: false }, { user: null }]) {
    const p = await pagina(base(), sessao);
    await assert.rejects(p.render, /redirect:\//);
    assert.equal(p.leituras.length, 0, "sem nenhuma leitura");
  }
}

async function contagens() {
  for (const tabela of ["properties", "contracts", "receipts"]) {
    const p = await pagina({ ...base(), erro: tabela });
    await assert.rejects(p.render, new RegExp(`contagem de ${tabela}`), "um erro não passa por zero");
  }
}

/** O <details> fechado de uma secção, só com o que está dentro dele. */
const dobra = (h, titulo) => {
  const d = h.split(`<details class="group"`).find((s) => new RegExp(`^><summary[^>]*><span[^>]*>${titulo}<`).test(s));
  assert.ok(d, `secção ${titulo}`);
  assert.doesNotMatch(h, /<details[^>]*\sopen/, "tudo fechado");
  return d;
};
const linha = (h, titulo) => dobra(h, titulo).split("</summary>")[0];

async function ecra() {
  const h = await (await pagina()).render();
  assert.match(h, />Administração<\/h1>/);
  assert.match(h, /3 frações · 4 contratos · 5\s?100 recibos/);
  const ordem = ["Importar recibos", "Fichas por completar", "Rendas pelos recibos", "Preços do INE",
    "Coeficientes", "Utilizadores", "Cópia de segurança"].map((t) => h.indexOf(`>${t}<`));
  assert.ok(ordem.every((i) => i >= 0) && ordem.join() === [...ordem].sort((a, b) => a - b).join(), "ordem por uso");
  assert.match(linha(h, "Fichas por completar"), />1</, "vendidos não contam");
  assert.match(linha(h, "Preços do INE"), /2026T1, atualizado a 05\/10\/2026/);
  assert.match(linha(h, "Coeficientes"), />2028</);
  assert.match(linha(h, "Utilizadores"), />2</);
  linha(h, "Rendas pelos recibos");
  linha(h, "Cópia de segurança");

  assert.match(dobra(h, "Fichas por completar"), /aria-label="Área de Rua do Ensaio p1"[\s\S]*Tipologia[\s\S]*VPT[\s\S]*Guardar<\/button>/);
  assert.match(dobra(h, "Rendas pelos recibos"), /Sincronizar agora/);
  assert.match(dobra(h, "Preços do INE"), /Atualizar do INE agora[\s\S]*Código[\s\S]*Adicionar[\s\S]*Freguesia Ensaio[\s\S]*9,50[\s\S]*aria-label="Apagar benchmark/);
  const coef = dobra(h, "Coeficientes");
  assert.match(coef, /Ano[\s\S]*Coeficiente[\s\S]*Guardar/);
  assert.match(coef, /1,0300/);
  assert.match(coef, /1,0256/, "os que já vêm na app");
  assert.match(coef, /<input[^>]*value="2029"/, "abre no primeiro ano em falta");
  const users = dobra(h, "Utilizadores");
  assert.match(users, /aria-label="Papel de outra@exemplo\.pt"[\s\S]*Administrador[\s\S]*Gestor[\s\S]*Leitura/);
  assert.match(users, /Authentication/);
  assert.match(dobra(h, "Cópia de segurança"), /href="\/api\/export"/);

  assert.doesNotMatch(h, />Notas<|<table|atencao|text-perda|bg-perda|—|uppercase|min-w-max|text-acao/);
}

function ficheiro(h) {
  const input = h.match(/<input[^>]*type="file"[^>]*>/)[0];
  assert.match(input, /accept="\.xlsx,\.xls,\.csv"/);
  assert.doesNotMatch(input, /class="[^"]*\bhidden\b|tabindex="-1"|disabled/, "alcançável por teclado");
  assert.match(input, /sr-only/);
  assert.match(h, /<label[^>]*focus-within:ring-2[^>]*>/);
}

async function vazios() {
  const d = { ...base(), properties: [fracao("p2")], ine: [], manual: [], update_coefficients: [] };
  const h = await (await pagina(d)).render();
  assert.doesNotMatch(h, /Fichas por completar/);
  assert.match(linha(h, "Preços do INE"), /sem dados/);
  assert.match(linha(h, "Coeficientes"), />2027</);
  ficheiro(h);
}

function diff() {
  const { Diff } = carregar("src/components/importar/diff.tsx", mocks);
  const plano = { novos: [{ receipt_number: "1/1" }], duplicados: 2, anulados: 1, totalNovos: 500,
    divergencias: [{ receipt_number: "1/2", ref_month: "2026-09-01", valorNaBase: 400, valorNoFicheiro: 410 }],
    matrizesDesconhecidas: ["9-U-9"], contratosDesconhecidos: [], invalidas: [{ linha: 7, porque: "sem valor legível" }] };
  const render = (props) => html(React.createElement(Diff, { plano, pending: false, podeImportar: true,
    onImportar: () => {}, onCancelar: () => {}, ...props }));
  const h = render();
  assert.match(h, /1 recibo novo, 2 já importados, 1 divergentes, 1 anulados, 1 ilegíveis\./);
  assert.match(h, /1\/2[\s\S]*set 2026[\s\S]*400,00[\s\S]*410,00/);
  assert.match(h, /9-U-9[\s\S]*linha 7: sem valor legível/);
  assert.match(h, />Importar 1 recibo<\/button>[\s\S]*Cancelar/);
  assert.doesNotMatch(h, /atencao|perda/, "avisos em neutro");
  const apagado = /<button[^>]*disabled=""[^>]*>(Importar|A importar)/;
  assert.doesNotMatch(h, apagado);
  assert.match(render({ pending: true }), apagado);
  assert.match(render({ podeImportar: false }), apagado);
  assert.match(render({ plano: { ...plano, novos: [] } }), apagado);
}

/** O que se envia às ações não mudou. */
function envio() {
  const { payloadDasFichas } = carregar("src/app/(app)/admin/fichas-card.tsx", mocks);
  const fichas = [{ id: "p1", name: "Um" }, { id: "p2", name: "Dois" }];
  assert.deepEqual(payloadDasFichas(fichas, { p1: { area: "85", typology: " T2 " }, p2: { area: " " } }),
    { payload: [{ id: "p1", area_m2: 85, typology: "T2", vpt: null }], ilegiveis: [] });
  assert.deepEqual(payloadDasFichas(fichas, { p2: { vpt: "abc" } }).ilegiveis, ["Dois"]);
}

/** A leitura do ficheiro alimenta a escrita de recibos. */
async function leitura() {
  const headers = ["Nº de Contrato", "Nº de Recibo", "Imóvel", "Locatário", "Data de Início", "Data de Fim",
    "Data de Recebimento", "Valor", "Importância Recebida", "Estado"];
  const linha = [" 100 ", "7", "000000-U-1", "Pessoa Ensaio", "2026-09-01", "2026-09-30", "2026-09-05", "500,00", "375,00", "Emitido"];
  const ler = (cabecalhos) => carregar("src/components/importar/ler-recibos.ts", {
    "@/lib/spreadsheet": { parseSpreadsheetFile: async () => ({ headers: cabecalhos,
      rows: [Object.fromEntries(headers.map((h, i) => [h, linha[i]]))] }) },
  }).lerRecibos({});
  assert.deepEqual(await ler(headers), [{ nContrato: "100", nRecibo: "7", matriz: "000000-U-1", locatario: "Pessoa Ensaio",
    dataInicio: "2026-09-01", dataFim: "2026-09-30", dataRecibo: "2026-09-05", valor: 500, importanciaRecebida: 375,
    estado: "Emitido" }]);
  await assert.rejects(ler(headers.filter((h) => h !== "Valor" && h !== "Importância Recebida")), /Não reconheci as colunas: valor/);
}

(async () => { await leitura(); await autorizacao(); await contagens(); await ecra(); await vazios(); diff(); envio();
  console.log("OK: Administração, acesso, contagens, secções, leitura, ficheiro por teclado, diff e envio (dados sintéticos)."); })()
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
