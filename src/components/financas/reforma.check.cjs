const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { carregar, raiz } = require("../carregar.cjs");

function separadoresEDestinos() {
  const m = carregar("src/components/financas/modelo.ts");
  const esperado = { mercado: "baratas", baratas: "baratas", concentracao: "resultado", despesas: "resultado",
    projecao: "resultado", poupanca: "impostos", impostos: "impostos", calendario: "calendario", desconhecido: "resultado" };
  for (const [tab, separador] of Object.entries(esperado)) assert.equal(m.separadorFinanceiro(tab), separador, tab);
  assert.equal(m.destinoImpostos({ ano: "2025", senhorio: "a b" }),
    "/financas?tab=impostos&ano=2025&senhorio=a+b");
}

function elementos(no) {
  if (!no || typeof no !== "object") return [];
  if (Array.isArray(no)) return no.flatMap(elementos);
  return [no, ...elementos(no.props?.children)];
}

async function separadores() {
  const kit = Object.fromEntries(["Lede", "Pilulas", "Linha", "Seccao"].map((n) => [n, () => null]));
  const mocks = { "@/components/kit": kit };
  const componentes = ["impostos/ano", "financas/resultado", "calendario/calendario",
    "financas/indicadores", "financas/baratas", "financas/concentracao", "rentabilidade/despesas", "rentabilidade/projecao"];
  for (const nome of componentes) mocks[`@/components/${nome}`] = { default: () => null };
  const tipo = (nome) => mocks[`@/components/${nome}`].default;
  for (const isAdmin of [false, true]) {
    mocks["@/lib/data"] = { getSession: async () => ({ isAdmin }) };
    const pagina = carregar("src/app/(app)/financas/page.tsx", mocks).default;
    const abrir = async (query) => elementos(await pagina({ searchParams: Promise.resolve(query) }));
    for (const tab of [undefined, "indicadores", "mercado", "baratas", "concentracao", "despesas", "projecao", "poupanca", "calendario"]) {
      const nos = await abrir({ tab });
      const tem = (nome) => nos.some((n) => n.type === tipo(nome));
      const admin = isAdmin && (tab === "despesas" || tab === "projecao");
      const analise = admin || tab === "concentracao";
      const baratas = tab === "mercado" || tab === "baratas";
      const outro = baratas || tab === "indicadores" || tab === "poupanca" || tab === "calendario";
      // Cada análise abre sozinha; Despesas e Projeção só para admin (o resto vê o Resultado).
      assert.equal(tem("financas/resultado"), !analise && !outro, `${tab} ${isAdmin}`);
      assert.equal(tem("financas/baratas"), baratas);
      assert.equal(tem("financas/indicadores"), tab === "indicadores");
      assert.equal(tem("financas/concentracao"), tab === "concentracao");
      assert.equal(tem("rentabilidade/despesas"), isAdmin && tab === "despesas");
      assert.equal(tem("rentabilidade/projecao"), isAdmin && tab === "projecao");
      assert.equal(tem("impostos/ano"), tab === "poupanca");
      assert.equal(nos.some((n) => n.props?.children === "Voltar ao Resultado"), analise);
      assert.equal(nos.some((n) => n.props?.titulo === "Ver também"), !analise && !outro);
      if (!analise && !outro) assert.deepEqual(nos.filter((n) => n.type === kit.Linha).map((n) => n.props.titulo),
        isAdmin ? ["Concentração", "Despesas", "Projeção"] : ["Concentração"]);
      const pilulas = nos.find((n) => n.type === kit.Pilulas).props;
      assert.deepEqual(pilulas.itens.map((i) => [i.id, i.rotulo]), [["resultado", "Resultado"],
        ["indicadores", "Indicadores"], ["valor", "Valor"], ["baratas", "Subir rendas"], ["impostos", "Impostos"], ["calendario", "Calendário"]]);
    }
    const nos = await abrir({ tab: "impostos", ano: "2025", senhorio: "s1" });
    const ano = nos.find((n) => n.type === tipo("impostos/ano"));
    assert.deepEqual(await ano.props.params, { ano: "2025" });
    assert.deepEqual(await ano.props.searchParams, { senhorio: "s1" });
    assert(!nos.some((n) => n.type === tipo("rentabilidade/despesas")));
    for (const [tab, nome] of isAdmin ? [["despesas", "rentabilidade/despesas"], ["projecao", "rentabilidade/projecao"]] : []) {
      const query = { tab, de: "2025-01", ate: "2025-12", q: "x", imovel: "p1", ambito: "familia", senhorio: "s1" };
      const analise = (await abrir(query)).find((n) => n.type === tipo(nome));
      assert.deepEqual(await analise.props.searchParams, query);
    }
  }
}

async function redirecionamentos() {
  const { prepareDestination } = require("next/dist/shared/lib/router/utils/prepare-destination");
  const config = carregar("next.config.ts").default;
  const regra = (await config.redirects()).find((r) => r.source === "/impostos");
  assert.equal(regra.destination, "/financas?tab=impostos");
  const destino = prepareDestination({ destination: regra.destination, appendParamsToQuery: true,
    params: {}, query: { ano: "2025", senhorio: "s1" } });
  assert.deepEqual({ ...destino.parsedDestination.query }, { ano: "2025", senhorio: "s1", tab: "impostos" });
  const antiga = (await config.redirects()).find((r) => r.source === "/mercado");
  assert.equal(antiga.destination, "/financas?tab=baratas");
  const pagina = carregar("src/app/(app)/impostos/page.tsx", {
    "next/navigation": { redirect: (url) => { throw new Error(url); } },
  }).default;
  await assert.rejects(() => pagina({ searchParams: Promise.resolve({ ano: "2025", senhorio: "s1" }) }),
    /\/financas\?tab=impostos&ano=2025&senhorio=s1/);
}

function custos() {
  const m = carregar("src/components/financas/modelo.ts");
  const property = { id: "p1", name: "Ensaio", matriz_article: "1-U-1-A" };
  const despesa = (category, amount, expense_date = "2025-12-31", property_id = "p1") =>
    ({ category, amount, expense_date, property_id });
  const despesas = [despesa("imi", 100.01), despesa("obras", 1000), despesa("conservacao", 1000),
    despesa("condominio", 999, "2025-12-31", "fora")];
  const entrada = { ativos: [{ property, contracts: [], valor: null }], despesas, fim: "2026-07-01" };
  const { rentabilidade } = carregar("src/lib/portfolio/rentabilidade.ts");
  const total = rentabilidade({ ...entrada, recibos: [] }).totais.custos;
  const linhas = m.custosPorCategoria(entrada, total);
  assert.equal(total, 766.68);
  assert.equal(Math.round(linhas.reduce((s, l) => s + l.valor, 0) * 100), Math.round(total * 100));
  assert.deepEqual(linhas.map((l) => l.categoria).sort(), ["conservacao", "imi", "obras"]);
  assert.deepEqual(m.custosPorCategoria({ ...entrada, despesas: [] }, 0), []);
  assert.deepEqual(m.custosPorRegistar(despesas, ["2025-08-01", "2026-07-01"]),
    ["Ainda não há IMI nem condomínio de 2026."]);
}

const React = require("react");
const link = { default: ({ children, ...props }) => React.createElement("a", props, children) };
const html = (no) => require("react-dom/server").renderToStaticMarkup(no).replace(/\s/g, " ");

async function verificarConcentracao() {
  let mapa;
  let dados;
  const real = carregar("src/lib/portfolio/dependencia.ts");
  const pagina = carregar("src/components/financas/concentracao.tsx", {
    "next/link": link,
    "@/lib/portfolio": { getSnapshot: async () => ({}) },
    "@/lib/portfolio/dependencia": { LIMITE_DE_DEPENDENCIA: real.LIMITE_DE_DEPENDENCIA, dependencia: () => dados },
    "@/components/graficos/mapa-areas": { MapaDeAreas: (p) => { mapa = p; return null; } },
  }).default;
  const p = (chave, quota, contratos = 5) => ({ chave, nome: `Grupo ${chave}`, renda: quota * 1000, quota, contratos, href: null });
  dados = { total: 1000, predio: [p("a", 0.26), p("b", 0.25, 1)], inquilino: [p("i", 0.11)],
    concelho: [p("c", 0.9)], titular: [p("?", 0.5)] };
  const saida = html(await pagina());
  assert.match(saida, /26% da renda vem de um prédio/);
  assert.match(saida, /Grupo a/);
  assert.equal(mapa.seSair, true);
  assert.deepEqual(mapa.vistas.map((v) => v.rotulo), ["Prédio", "Inquilino", "Concelho", "Titular"]);
  assert.deepEqual(mapa.vistas.map((v) => v.areas.map((a) => a.tom)), [["futuro", "tinta"], ["futuro"], ["tinta"], ["neutro"]]);
  assert.equal(mapa.vistas[0].areas[1].detalhe, "1 contrato");
  dados = { total: 0, predio: [], inquilino: [], concelho: [], titular: [] };
  assert.match(html(await pagina()), /Sem rendas em vigor/);
}

function verificarTipografia() {
  const pastas = ["rentabilidade", "impostos", "controlo", "fracao"];
  const ficheiros = pastas.flatMap((p) => fs.readdirSync(path.join(raiz, "src/components", p))
    .filter((f) => f.endsWith(".tsx")).map((f) => `src/components/${p}/${f}`));
  ficheiros.push(...["resultado", "resultado-listas", "baratas", "concentracao"].map((f) => `src/components/financas/${f}.tsx`));
  for (const f of ficheiros) assert.doesNotMatch(fs.readFileSync(path.join(raiz, f), "utf8"),
    /text-\[(?:[0-9]|1[01])px\]|text-(?:2xs|3xs)|text-\[0\.[0-6][0-9]*rem\]/, f);
}

(async () => {
  verificarTipografia();
  separadoresEDestinos();
  custos();
  await verificarConcentracao();
  await separadores();
  await redirecionamentos();
  console.log("OK: Finanças, separadores e redirects (dados sintéticos).");
})().catch((erro) => { console.error(erro); process.exitCode = 1; });
