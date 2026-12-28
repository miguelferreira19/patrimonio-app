// Pesquisa global: a rota (papéis, paginação, erros) e o componente (carregador e linha).
// Dados sintéticos.
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { carregar } = require("./carregar.cjs");

const puro = carregar("src/lib/portfolio/pesquisa.ts");
const snap = {
  nomesCurtos: { p1: "Ensaio 1" },
  ativos: [{ property: { id: "p1", name: "1ESQ", matriz_article: "1-U-1-A", address: "RUA DO ENSAIO" } }],
};

const ficheiro = (name) => ({ id: name, name });
/** Bucket falso: pagina por offset e limit, como o Storage. */
function bucket(objetos, falha) {
  const pedidos = [];
  const list = async (pasta, { limit, offset }) => {
    pedidos.push(offset);
    return falha ? { data: null, error: { message: "x" } }
      : { data: objetos.slice(offset, offset + limit), error: null };
  };
  return { pedidos, storage: { from: () => ({ list }) } };
}

function rota(sessao) {
  return carregar("src/app/api/pesquisa/route.ts", {
    "@/lib/data": { getSession: async () => sessao },
    "@/lib/portfolio": { getSnapshot: async () => snap, getSnapshotLeve: async () => snap },
    "@/lib/portfolio/pesquisa": { ...puro, construirIndice: () => [{ id: "so-base" }] },
  }).GET;
}
const pedido = (q = "") => new Request(`http://ensaio/api/pesquisa${q}`);

async function verificarRota() {
  const semSessao = bucket([]);
  const negado = await rota({ user: null, isAdmin: false, supabase: semSessao })(pedido("?docs=1"));
  assert.equal(negado.status, 403);
  assert.equal(semSessao.pedidos.length, 0, "sem sessão não se lê nada");

  const base = bucket([]);
  const r = await rota({ user: {}, isAdmin: false, supabase: base })(pedido());
  assert.equal(r.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await r.json(), [{ id: "so-base" }]);
  assert.equal(base.pedidos.length, 0, "o primeiro pedido não espera pelo arquivo");

  // Primeira página cheia, com uma pasta e o marcador pelo meio: a segunda tem de ser lida.
  const objetos = [{ id: null, name: "pasta" }, ficheiro(".emptyFolderPlaceholder"), ficheiro("geral__irs.pdf"),
    ...Array.from({ length: 996 }, (_, i) => ficheiro(`1-U-1-A__anexo_${i}.pdf`)), ficheiro("9-U-9-Z__orfao.pdf"), ficheiro("1-U-1-A__ultimo.pdf")];
  for (const [role, total] of [["admin", 999], ["gestor", 997], ["viewer", 997]]) {
    const isAdmin = role === "admin";
    const cliente = bucket(objetos);
    const resposta = await rota({ user: {}, role, isAdmin, supabase: cliente })(pedido("?docs=1"));
    assert.equal(resposta.headers.get("Cache-Control"), "no-store");
    const docs = await resposta.json();
    assert.deepEqual(cliente.pedidos, [0, 1000]);
    assert.equal(docs.length, total);
    assert.equal(docs.some((d) => d.sub === "Geral"), isAdmin, "geral é só do admin");
    assert.equal(docs.some((d) => /9-U-9-Z/.test(d.id)), isAdmin, "sem casa é só do admin");
    assert.equal(docs.at(-1).href, "/arquivo?fracao=p1");
  }

  const erro = await rota({ user: {}, isAdmin: true, supabase: bucket([], true) })(pedido("?docs=1"));
  assert.equal(erro.status, 502);
}

async function verificarCarregador() {
  const m = carregar("src/components/pesquisa.tsx");
  const pedidos = [];
  let falha = false;
  global.fetch = async (url) => {
    pedidos.push(url);
    if (falha === true || falha === url) return { ok: false, status: 502 };
    return { ok: true, json: async () => [{ id: url }] };
  };
  const agora = Date.now;
  let relogio = 1_000_000;
  Date.now = () => relogio;

  falha = true;
  await m.pedirIndice("base");
  assert.equal(m.indiceAtual("base").falhou, true);
  assert.equal(m.indiceAtual("base").itens, null);

  falha = "/api/pesquisa?docs=1";
  await Promise.all([m.pedirIndice("base"), m.pedirIndice("base"), m.pedirIndice("docs")]);
  assert.equal(pedidos.length, 3, "a falha não fica guardada e duas chamadas fazem um pedido");
  assert.equal(m.indiceAtual("base").falhou, false);
  assert.equal(m.indiceAtual("base").itens.length, 1, "os documentos falham sozinhos");
  assert.equal(m.indiceAtual("docs").falhou, true);

  falha = false;
  await m.pedirIndice("base");
  await m.pedirIndice("docs");
  assert.equal(pedidos.length, 4, "apontar e abrir logo a seguir é um só pedido da base");

  relogio += 10_001;
  await m.pedirIndice("docs");
  assert.equal(pedidos.length, 4, "os documentos valem 5 minutos");
  falha = true;
  const atualizar = m.pedirIndice("base");
  assert.equal(m.indiceAtual("base").itens.length, 1, "velho mostra-se enquanto atualiza");
  await atualizar;
  assert.equal(pedidos.length, 5, "ao abrir mais tarde, a dívida volta a pedir-se");
  assert.equal(m.indiceAtual("base").falhou, true, "e avisa que pode ser antiga");
  assert.equal(m.indiceAtual("base").itens.length, 1, "uma atualização falhada não apaga");

  global.fetch = async () => ({ ok: false, status: 403 });
  await m.pedirIndice("base");
  assert.equal(m.indiceAtual("base").itens, null, "sem sessão não se mostra o que havia");
  Date.now = agora;
}

function verificarLinha() {
  const { Resultado } = carregar("src/components/pesquisa.tsx");
  const html = (estado) => renderToStaticMarkup(React.createElement(Resultado, {
    id: "r0", escolhido: true, onEscolher() {}, onAbrir() {},
    r: { id: "i", tipo: "inquilino", titulo: "Ana Sousa", sub: "Ensaio 1", href: "/x", chave: "", estado },
  }));
  const divida = html({ texto: "Em atraso", tom: "perda", valor: 1234, detalhe: "set, out" });
  assert.match(divida, /role="option"/);
  assert.match(divida, /text-perda/);
  assert.match(divida, /1\s?234/);
  assert.match(divida, /Em atraso/);
  assert.match(divida, /set, out/);
  const pago = html({ texto: "Pago", tom: "tinta" });
  assert.match(pago, /Pago/);
  assert.doesNotMatch(pago, /perda/);
  assert.doesNotMatch(html(undefined), /perda|Pago/);
}

verificarRota().then(verificarCarregador).then(verificarLinha)
  .then(() => console.log("OK: Pesquisa, rota, carregador e linha (dados sintéticos)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
