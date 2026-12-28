// N.º 40: documentos numa só página, por casa. SSR com dados sintéticos, sem sessão nem rede.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const raiz = process.cwd();
const original = Module._load;
let ctx;
Module._load = function (nome, parent, main) {
  if (nome === "next/link") return ({ children, ...props }) => React.createElement("a", props, children);
  if (nome === "next/navigation") return {
    notFound: () => { throw new Error("404"); },
    redirect: (destino) => { throw new Error(`REDIRECT:${destino}`); },
  };
  if (nome === "@/lib/data") return { getSession: async () => ({ isAdmin: ctx.admin, supabase: ctx.supabase }) };
  if (nome === "@/lib/portfolio") return { getSnapshot: async () => ctx.snap, getSnapshotLeve: async () => ctx.snap };
  if (nome === "@/components/forms") return { useAction: () => ({ pending: false, error: null, run: () => {} }) };
  if (nome === "@/lib/actions/documentos") return { apagarDocumento: () => {} };
  if (nome === "@/components/documentos/carregar") return {
    Carregar: ({ fracoes, destino }) => React.createElement("div", {
      "data-carregar": destino ? destino.matriz : "todas", "data-casas": fracoes.map((f) => f.label).join("|"),
    }),
  };
  return original.call(this, nome.startsWith("@/") ? path.join(raiz, "src", nome.slice(2)) : nome, parent, main);
};
for (const extensao of [".ts", ".tsx"]) require.extensions[extensao] = (modulo, ficheiro) => {
  const resultado = ts.transpileModule(fs.readFileSync(ficheiro, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    fileName: ficheiro,
  });
  modulo._compile(resultado.outputText, ficheiro);
};

const A = "111111-U-10-A", B = "111111-U-2-B";
const FICHEIROS = [
  "111111-U-10-A__recibo_obra.pdf", "111111-U-10-A__111111-U-10-A.pdf", "111111-U-10-A__contrato.pdf",
  "111111-U-10-A__arrendamento.pdf", "111111-U-2-B__contrato_2019.pdf",
  "geral__IRS_2025.pdf", "999999-U-1-Z__caderneta.pdf",
];
function supabase(nomes, erro) {
  return { storage: { from: () => ({
    list: async () => (erro ? { data: null, error: { message: "bucket em falta" } }
      : { data: nomes.map((name) => ({ id: name, name, updated_at: "2026-03-05T10:00:00Z", metadata: { size: 2048 } })), error: null }),
    createSignedUrls: async (paths) => ({ data: paths.map((p) => ({ path: p, signedUrl: `https://exemplo.invalid/${p}` })) }),
  }) } };
}
const ativo = (id, nome, artigo, contrato) => ({
  property: { id, name: nome, matriz_article: artigo, address: "Rua do Ensaio", status: "arrendado" },
  activeContract: contrato ?? null, rendaAtualizavel: null, arrears: null,
});
const contrato = { id: "c1", tenant_name: "Pessoa Sintética", start_date: "2020-01-01" };
const snap = {
  hoje: "2026-11-13",
  ativos: [ativo("p10", "Casa Dez", A, contrato), ativo("p2", "Casa Dois", B), ativo("s", "Sem Artigo", null)],
  nomesCurtos: { p10: "Ensaio 10", p2: "Ensaio 2", s: "Sem Artigo" },
};
const preparar = (admin, { ficheiros = FICHEIROS, erro = false } = {}) => {
  ctx = { admin, snap, supabase: supabase(ficheiros, erro) };
};
const pagina = async (ficheiro, query = {}) => {
  const Pagina = require(path.join(raiz, "src/app/(app)", ficheiro)).default;
  return renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve(query) }));
};
const arquivo = (query) => pagina("arquivo/page.tsx", query);
const conta = (html, texto) => html.split(texto).length - 1;

async function main() {
  // /documentos só redireciona
  await assert.rejects(pagina("documentos/page.tsx"), { message: "REDIRECT:/arquivo" });
  await assert.rejects(pagina("documentos/page.tsx", { fracao: "a b&c" }), { message: "REDIRECT:/arquivo?fracao=a%20b%26c" });

  // Agrupamento e pesquisa (função pura)
  const { agruparPorCasa, procurar, casasDoSnapshot } = require("./modelo.ts");
  const { lerArquivo } = require("./lista.tsx");
  const { docs } = await lerArquivo(supabase(FICHEIROS));
  const casas = casasDoSnapshot(snap);
  const grupos = agruparPorCasa(docs, casas, true);
  assert.deepEqual(grupos.map((g) => g.nome), ["Ensaio 2", "Ensaio 10", "Geral", "Sem casa na app"]);
  assert.deepEqual(grupos.map((g) => g.href), ["/arquivo?fracao=p2", "/arquivo?fracao=p10", "/arquivo?fracao=geral", null]);
  assert.deepEqual(grupos[1].docs.map((d) => d.titulo), ["Caderneta", "Contrato", "Contrato", "Recibo obra"]);
  assert.deepEqual(grupos[1].docs.map((d) => d.repetido), [false, true, true, false]);
  assert.equal(grupos[3].docs[0].artigo, "999999-U-1-Z");
  assert.deepEqual(agruparPorCasa(docs, casas, false).map((g) => g.nome), ["Ensaio 2", "Ensaio 10"]);
  const achados = (q, tipo = "todos") => procurar(grupos, q, tipo).flatMap((g) => g.docs.map((d) => d.nome));
  assert.deepEqual(achados("recibo_obra"), ["recibo_obra.pdf"], "nome do ficheiro");
  assert.deepEqual(achados("recibo obra"), ["recibo_obra.pdf"], "título");
  assert.deepEqual(achados("ensaio 2"), ["contrato_2019.pdf"], "nome curto");
  assert.deepEqual(achados("casa dois contrato"), ["contrato_2019.pdf"], "nome completo");
  assert.equal(achados("", "contrato").length, 3);
  assert.deepEqual(procurar(grupos, "não existe nada", "todos"), []);

  // Lista por casa
  preparar(false);
  let html = await arquivo();
  assert.match(html, /5 documentos em 2 casas/);
  assert.ok(html.indexOf(">Ensaio 2") > 0 && html.indexOf(">Ensaio 2") < html.indexOf(">Ensaio 10"));
  assert.match(html, /href="\/arquivo\?fracao=p10"/);
  assert.match(html, /title="recibo_obra.pdf"[^>]*>Recibo obra</);
  assert.doesNotMatch(html, />recibo_obra.pdf</, "nome do ficheiro só quando o título repete");
  assert.match(html, />contrato.pdf</);
  assert.match(html, />arrendamento.pdf</);
  assert.doesNotMatch(html, /Geral|Sem casa|IRS|999999|data-carregar|separador|>IRS/);
  preparar(true);
  html = await arquivo();
  assert.match(html, /7 documentos em 2 casas/);
  assert.match(html, /href="\/arquivo\?fracao=geral"/);
  assert.match(html, /Sem casa na app/);
  assert.match(html, /Artigo 999999-U-1-Z/);
  assert.match(html, /<summary[^>]*>Guardar documentos<\/summary>/);
  assert.match(html, /data-carregar="todas" data-casas="[^"]*Casa Dez[^"]*Casa Dois"/);

  // Vista de uma casa
  preparar(false);
  html = await arquivo({ fracao: "p10" });
  assert.match(html, /‹ Documentos/);
  assert.match(html, /Casa Dez/);
  assert.match(html, /05\/03\/2026/, "a data vê-se na casa");
  assert.match(html, /href="\/fracoes\/p10"/);
  assert.match(html, />Caderneta</);
  assert.doesNotMatch(html, /contrato_2019|Apagar|data-carregar/);
  assert.match(html, /<details(?![^>]*open)[^>]*><summary[^>]*>Cartas e acordos/);
  for (const destino of ["/api/minuta/cessao/c1", "/api/minuta/revogacao/c1", "/cartas/oposicao/c1"]) {
    assert.ok(html.includes(`href="${destino}"`), destino);
  }
  assert.doesNotMatch(html, /href="\/carta\/c1"/, "sem coeficiente a carta de renda não se oferece");
  assert.match(html, /coeficiente de atualização/);
  snap.ativos[0].rendaAtualizavel = { podeEnviarCarta: true, eligibleSince: "2026-01-01", suggestedRent: 510 };
  snap.ativos[0].arrears = { severity: "atraso", streak: 3 };
  html = await arquivo({ fracao: "p10" });
  for (const destino of ["/carta/c1", "/cartas/interpelacao/c1", "/cartas/acordo/c1"]) {
    assert.ok(html.includes(`href="${destino}"`), destino);
  }
  preparar(true);
  html = await arquivo({ fracao: "p10" });
  assert.equal(conta(html, 'title="Apagar"'), 4);
  assert.match(html, new RegExp(`data-carregar="${A}"`));
  html = await arquivo({ fracao: "p2" });
  assert.doesNotMatch(html, /Cartas e acordos|\/api\/minuta|\/cartas\//);
  html = await arquivo({ fracao: "s" });
  assert.doesNotMatch(html, /data-carregar/);
  assert.match(html, /artigo matricial/);
  await assert.rejects(arquivo({ fracao: "nao-existe" }), { message: "404" });

  // Geral e órfãos: só admin
  html = await arquivo({ fracao: "geral" });
  assert.match(html, /IRS 2025/);
  assert.match(html, /Artigo 999999-U-1-Z/);
  assert.equal(conta(html, 'title="Apagar"'), 2);
  assert.match(html, /data-carregar="todas"/);
  preparar(false);
  await assert.rejects(arquivo({ fracao: "geral" }), { message: "404" });

  // Erro e vazio
  for (const query of [{}, { fracao: "p10" }]) {
    preparar(true, { erro: true });
    html = await arquivo(query);
    assert.match(html, /Não foi possível abrir o arquivo. Atualiza a página para tentar outra vez./);
    assert.doesNotMatch(html, /SQL|Supabase|bucket|data-carregar/);
  }
  preparar(false, { ficheiros: [] });
  assert.match(await arquivo(), /class="vazio[^"]*">Ainda não há documentos\./);
  preparar(false, { ficheiros: ["geral__IRS_2025.pdf"] });
  assert.match(await arquivo(), /Ainda não há documentos\./);
  console.log("Documentos: redireção, casas, pesquisa, papéis, cartas, erro e vazio OK.");
}
main().catch((erro) => { console.error(erro); process.exitCode = 1; });
