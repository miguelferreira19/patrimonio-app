const assert = require("node:assert/strict");
const { carregar } = require("../carregar.cjs");

function controlo() {
  const m = carregar("src/components/controlo/modelo.ts");
  const contrato = { id: "c1", pf_contract_no: "pf1", tenant_name: "Oficina Azul, Lda", tenant_nif: null };
  const atualizacao = { contract_id: "c1", new_rent: 510 };
  const ctx = m.contextoDoControlo([contrato], [atualizacao], "2026-11-13");
  assert.equal(ctx.contratos[0].empresa, true);
  assert.deepEqual(ctx.contratos[0].atualizacoes, [atualizacao]);
  for (const nif of ["512345678", "612345678", "912345678"]) {
    assert.equal(m.eEmpresa({ tenant_nif: nif, tenant_name: "Azul" }), true);
  }
  for (const nome of ["Azul, Lda.", "Azul S.A.", "Azul Unipessoal"]) {
    assert.equal(m.eEmpresa({ tenant_nif: null, tenant_name: nome }), true);
  }
  assert.equal(m.eEmpresa({ tenant_nif: "212345678", tenant_name: "Joana Silva" }), false);
  const sinais = [{ id: "a", tipo: "emissao_tardia" }, { id: "b", tipo: "anulado_reemitido" },
    { id: "c", tipo: "valor_diferente" }, { id: "d", tipo: "valor_diferente" }];
  const estados = [{ kind: "controlo", subject: "a", dismissed_at: "2026-11-13", note: "Visto" },
    { kind: "controlo", subject: "b", dismissed_at: "2026-11-13", note: "Justificado" },
    { kind: "prazo", subject: "c", dismissed_at: "2026-11-13" }];
  const lista = m.listaDeSinais(sinais, estados, "por_ver");
  assert.deepEqual(lista.visiveis.map((s) => s.id), ["c", "d"]);
  assert.equal(lista.contagens.emissao, 1);
  assert.equal(lista.contagens.anulados, 1);
  assert.equal(lista.estados.get("b"), "Justificado");
  assert.deepEqual(m.listaDeSinais(sinais, estados, "emissao").visiveis.map((s) => s.id), ["a"]);
  // O URL da ficha é opaco (idPublico): o nome/NIF não aparece.
  assert.match(m.ligacaoDoContrato("pf1", [contrato]), /^\/inquilinos\/i[0-9a-z]+$/);
  assert.equal(m.ligacaoDoContrato("desconhecido", [contrato]), undefined);
}

async function autorizacao() {
  for (const [role, isAdmin] of [["viewer", false], ["gestor", false], ["viewer", true]]) {
    let leituras = 0;
    const pagina = carregar("src/app/(app)/controlo/page.tsx", {
      "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
      "@/lib/data": { getSession: async () => ({ role, isAdmin }) },
      "@/lib/controlo-load": { carregarObservacoes: async () => { leituras++; } },
      "@/components/controlo/painel": { default: () => null },
      "@/components/controlo/carregar": { carregarControlo: async () => { leituras++; } },
    });
    await assert.rejects(() => pagina.default({ searchParams: Promise.resolve({}) }), /redirect:\//);
    assert.equal(leituras, 0);
  }
  let leituras = 0;
  const vazio = () => null;
  const pagina = carregar("src/app/(app)/controlo/page.tsx", {
    "next/navigation": { redirect: () => { throw new Error("redirect inesperado"); } },
    "@/lib/data": { getSession: async () => ({ role: "admin", isAdmin: true }) },
    "@/lib/controlo-load": { carregarObservacoes: async () => ({ tabelaEmFalta: true }) },
    "@/components/ui": { EmptyState: vazio },
    "@/components/controlo/painel": { default: () => null },
    "@/components/controlo/carregar": { carregarControlo: async () => { leituras++; } },
  });
  const resultado = await pagina.default({ searchParams: Promise.resolve({}) });
  assert.equal(resultado.type, vazio);
  assert.match(resultado.props.children, /depois de aplicar a migração e da primeira recolha/);
  assert.equal(leituras, 0);
}

const sinal = (i, extra = {}) => ({ id: `emissao_tardia:${i}`, tipo: "emissao_tardia", gravidade: 1,
  contrato: `pf${i % 8}`, inquilino: `Inquilino ${i % 8}`, conta: "Conta Azul",
  dia: `2026-10-${String((i % 28) + 1).padStart(2, "0")}`, texto: `Frase repetida ${i}`, dias: 11 + (i % 32), ...extra });
const anulado = { id: "anulado_sem_substituto:x", tipo: "anulado_sem_substituto", gravidade: 3, contrato: "pfx",
  inquilino: "Oficina Azul", conta: "Conta Azul", dia: "2026-09-02", texto: "Set 2026 sem substituto (ensaio)." };
const muitos = () => [...Array.from({ length: 75 }, (_, i) => sinal(i)), anulado];
const marca = (subject, note = "Visto") => ({ kind: "controlo", subject, dismissed_at: "2026-11-13", note });

function agrupamento() {
  const m = carregar("src/components/controlo/modelo.ts");
  const entrada = muitos();
  const grupos = m.agruparSinais(entrada);
  assert.deepEqual(grupos.map((g) => [g.tipo, g.titulo, g.gravidade]), [
    ["anulado_sem_substituto", "1 recibo anulado sem substituto", 3],
    ["emissao_tardia", "75 recibos emitidos tarde", 1],
  ]);
  assert.equal(grupos[1].resumo, "8 inquilinos, até 42 dias");
  assert.equal(grupos[1].maximo, 42);
  assert.equal(typeof grupos[1].mediana, "number");
  assert.equal(grupos[0].resumo, "1 inquilino");
  const datas = grupos[1].sinais.map((s) => s.dia);
  assert.deepEqual(datas, [...datas].sort().reverse(), "do mais recente para o mais antigo");
  assert.equal(entrada[0].id, "emissao_tardia:0", "não ordena a lista recebida");
  assert.deepEqual(m.agruparSinais([]), []);
  assert.equal(m.agruparSinais([sinal(1)])[0].titulo, "1 recibo emitido tarde");
  assert.equal(m.agruparSinais([anulado, { ...anulado, id: "y" }])[0].titulo, "2 recibos anulados sem substituto");
  const tres = m.agruparSinais([sinal(1, { dias: 10 }), sinal(2, { dias: 20 }), sinal(3, { dias: 90 })])[0];
  assert.deepEqual([tres.mediana, tres.maximo], [20, 90]);
  const estados = new Map([["emissao_tardia:3", "Visto"]]);
  const ids = m.idsPorVer(grupos[1].sinais, estados);
  assert.equal(ids.length, 74);
  assert.ok(!ids.includes("emissao_tardia:3") && !ids.includes(anulado.id), "só os por ver do grupo");
  assert.equal(m.sinaisPorVer(entrada, [marca("emissao_tardia:3"), marca(anulado.id, "Justificado")]), 74);
}

async function emBlocos() {
  const m = carregar("src/components/controlo/modelo.ts");
  const ids = Array.from({ length: 450 }, (_, i) => `s${i}`);
  const blocos = [];
  assert.deepEqual(await m.marcarEmBlocos(ids, "Visto", async (b) => { blocos.push(b.length); return { ok: true }; }),
    { marcados: 450 });
  assert.deepEqual(blocos, [200, 200, 50]);
  for (const falha of [async () => ({ ok: false, error: "sem rede" }), async () => { throw new Error("sem rede"); }]) {
    let n = 0;
    const r = await m.marcarEmBlocos(ids, "Visto", async () => (++n === 2 ? falha() : { ok: true }));
    assert.equal(n, 2, "para no primeiro erro");
    assert.equal(r.marcados, 200);
    assert.ok(r.erro);
  }
}

function ecra() {
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const Painel = carregar("src/components/controlo/painel.tsx", {
    "next/link": { default: ({ children, ...props }) => React.createElement("a", props, children) },
    "@/lib/actions/insights": { dismissInsight: async () => ({ ok: true }), marcarSinais: async () => ({ ok: true }) },
  }).default;
  const emissao = { porConta: new Map(), porContrato: new Map([["pf1", { mediana: 4, n: 2 }]]) };
  const render = (sinais, estados = [], ver) => renderToStaticMarkup(React.createElement(Painel,
    { dados: { sinais, emissao, estados, contratos: [{ id: "c1", pf_contract_no: "pf1", tenant_name: "Inquilino 1" }] }, ver }))
    .replaceAll("<!-- -->", "");

  const html = render(muitos());
  assert.doesNotMatch(html, /perda/, "laranja só para dívida");
  assert.match(html, /Sinais por ver<\/p><div[^>]*>76<\/div>/);
  assert.doesNotMatch(html, /76 sinais/, "o número não se repete");
  assert.match(html, /1 recibo anulado sem substituto[\s\S]*75 recibos emitidos tarde/);
  assert.doesNotMatch(html, /Frase repetida/, "o texto comum aparece uma vez, no topo do grupo");
  assert.equal(html.split("Precisão de 3 a 4 dias").length - 1, 1);
  assert.match(html, /Set 2026 sem substituto \(ensaio\)/, "o que só está no texto mantém-se");
  assert.match(html, /Marcar todos como vistos[\s\S]*Justificar todos/);
  assert.equal(html.split("Marcar todos como vistos").length - 1, 1, "sem botão de grupo com um só por ver");
  assert.match(html, /role="status"/);
  assert.match(html, /<summary[\s\S]*Detalhes<\/summary>[\s\S]*Dias até à emissão[\s\S]*Emissão por inquilino/);
  assert.doesNotMatch(html, /<table/);
  assert.match(html, /href="\/inquilinos\/i[0-9a-z]+"/);

  assert.match(render([sinal(1)]), /Sinal por ver<\/p><div[^>]*>1<\/div>/);
  const vazio = render([]);
  assert.match(vazio, /Nada por ver/);
  assert.doesNotMatch(vazio, /Sinais por ver|Marcar todos|perda/);
  const marcados = render([sinal(1), sinal(2)], [marca("emissao_tardia:1"), marca("emissao_tardia:2", "Justificado")], "emissao");
  assert.match(marcados, />Visto<\/span>/);
  assert.match(marcados, />Justificado<\/span>/);
  assert.doesNotMatch(marcados, /Marcar todos/);
  const mes = render([sinal(1, { tipo: "mes_saltado", id: "mes_saltado:pf1:2026-03-01", dia: "2026-03-01", dias: undefined })]);
  assert.doesNotMatch(mes, /01\/03\/2026/, "um mês não é um dia");
}

async function acao() {
  let role = "admin";
  const escritas = [];
  const { marcarSinais } = carregar("src/lib/actions/insights.ts", {
    "next/cache": { revalidatePath: () => {} },
    "@/lib/supabase/server": { createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
      from: (tabela) => tabela === "profiles"
        ? { select: () => ({ eq: () => ({ single: async () => ({ data: { role } }) }) }) }
        : { upsert: async (linhas, opcoes) => { escritas.push({ tabela, linhas, opcoes }); return { error: null }; } },
    }) },
  });
  assert.equal((await marcarSinais(["a", "b", "a"], "Justificado")).ok, true);
  assert.equal(escritas.length, 1);
  assert.equal(escritas[0].tabela, "insight_state");
  assert.equal(escritas[0].opcoes.onConflict, "kind,subject");
  assert.deepEqual(escritas[0].linhas.map((l) => [l.kind, l.subject, l.note]),
    [["controlo", "a", "Justificado"], ["controlo", "b", "Justificado"]]);
  for (const [ids, nota] of [[[], "Visto"], [Array.from({ length: 201 }, (_, i) => `s${i}`), "Visto"], [["a"], "Outra"]]) {
    assert.equal((await marcarSinais(ids, nota)).ok, false);
  }
  for (role of ["gestor", "viewer"]) assert.equal((await marcarSinais(["a"], "Visto")).ok, false);
  assert.equal(escritas.length, 1, "nada escrito nas recusas");
}

async function tudo() {
  controlo();
  agrupamento();
  await emBlocos();
  ecra();
  await acao();
  await autorizacao();
}

tudo().then(() => console.log("OK: Controlo, grupos, lote, ecrã, ação, autorização e tabela em falta (dados sintéticos)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
