// Check de ecrã das Cartas: lista, carta de subida, marca "gerada" e .docx. Dados sintéticos.
const assert = require("node:assert/strict");
const Module = require("node:module");
const { renderToStaticMarkup } = require("react-dom/server");
const E = require("../ensaio.cjs");

const marcadas = [];
const locadores = [{ nif: 100000001, nome: "ANA MARIA EXEMPLO COSTA" }];
const carregar = Module._load;
Module._load = function (nome, ...resto) {
  if (nome === "@/lib/data") return { getSession: async () => ({
    isAdmin: E.contexto.admin, user: E.contexto.semSessao ? null : {},
    supabase: { from: () => ({ select: async () => ({ data: [{ locadores }], error: null }) }) },
  }) };
  if (nome === "@/lib/actions/insights") return { marcarFeitos: async (c) => (marcadas.push(c), { ok: true }) };
  if (nome === "next/navigation") return { notFound: () => { throw new Error("notFound"); } };
  return carregar.call(this, nome, ...resto);
};

const { buildSnapshot } = require("../../lib/portfolio/snapshot.ts");
const { rendasBaratas } = require("../../lib/portfolio/baratas.ts");
const { chaveDaCartaDeCobranca } = require("../../lib/portfolio/feito.ts");
const { devedores, rotaDoInquilino } = require("../../lib/portfolio/inquilinos.ts");
const { cartaDeSubida, conjuntoDeSubidas } = require("./dados.ts");
const acoes = require("./acoes.tsx");
const { marcarCartas, obterWord } = acoes;
// O que cada botão pede e marca não se vê no HTML: apanha-se nas props.
const props = {};
for (const nome of ["GerarSubidas", "AcoesDaCarta"]) {
  const original = acoes[nome];
  acoes[nome] = (p) => { props[nome] = p; return original(p); };
}

const ID = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const texto = (el) => renderToStaticMarkup(el).replaceAll("<!-- -->", "").replace(/[\u00a0\u202f]/g, " ");
const refazer = () => { E.contexto.snap = buildSnapshot(E.contexto.raw, new Date("2026-11-13T12:00:00Z")); };

/** 1: João (deve desde `desde`), 2: Maria (termo em 2027), 3: Rita, 4: Nuno (faz 12 meses em janeiro). */
function cenario({ desde = "2026-10-01", admin = true, segundo = false } = {}) {
  E.contexto = E.ensaio();
  const raw = E.contexto.raw;
  const base = raw.contracts[0];
  const pagos = raw.payments.filter((p) => p.contract_id === "c1");
  const gente = [[1, "JOÃO SILVA", "2025-01-01", desde], [2, "MARIA EXEMPLO", "2025-01-01"],
    [3, "RITA EXEMPLO", "2025-01-01"], [4, "NUNO EXEMPLO", "2026-01-01"],
    ...(segundo ? [[5, "JOÃO SILVA", "2025-01-01", desde]] : [])];
  raw.properties = gente.map(([n]) => ({ id: `p${n}`, name: `Rua do Ensaio ${n}`, address: `Rua do Ensaio ${n}`,
    status: "arrendado", typology: "T2" }));
  raw.contracts = gente.map(([n, tenant_name, start_date]) => ({ ...base, id: ID(n), property_id: `p${n}`,
    tenant_name, start_date, expected_end_date: n === 2 ? "2027-06-30" : n === 3 ? "2026-01-31" : null }));
  raw.payments = raw.paymentsRecentes = gente.flatMap(([n, , , falta]) => pagos
    .filter((p) => !falta || p.ref_month < falta).map((p) => ({ ...p, id: `${n}-${p.id}`, contract_id: ID(n) })));
  raw.landlords = [{ id: "a", name: "Ana Costa", nif: "100000001" }, { id: "b", name: "Bruno Dias", nif: "100000002" }];
  raw.owners = gente.flatMap(([n]) => ["a", "b"].map((l, i) => ({ property_id: `p${n}`, landlord_id: l, quota: 60 - i * 20 })));
  raw.coefficients = [{ year: 2027, coefficient: 1.02 }];
  E.contexto.admin = admin;
  refazer();
}

const lista = async () => texto(await require("../../app/(app)/cartas/page.tsx").default());
const subida = async (id) => texto(await require("../../app/(app)/carta/[contractId]/page.tsx")
  .default({ params: Promise.resolve({ contractId: id }) }));
const carta = async (tipo, id) => texto(await require("../../app/(app)/cartas/[tipo]/[contractId]/page.tsx")
  .default({ params: Promise.resolve({ tipo, contractId: id }), searchParams: Promise.resolve({}) }));
const entre = (html, a, b) => html.slice(html.indexOf(a), b ? html.indexOf(b) : undefined);

async function verificarLista() {
  cenario({ segundo: true });
  let html = await lista();
  const cobranca = entre(html, ">Cobrança<", ">Subir a renda<");
  assert.equal(cobranca.split("João Silva").length - 1, 1, "uma linha por devedor, mesmo com 2 contratos");
  assert.ok(cobranca.includes(`href="${rotaDoInquilino("nome:joao silva")}"`), "2 contratos: liga à ficha");
  assert.match(cobranca, /1 mês em atraso/);
  assert.match(html, /Falta a morada de Ana Costa e Bruno Dias nas cartas/);
  assert.ok(html.indexOf("Falta a morada") < html.indexOf(">Cobrança<"), "no topo");
  assert.match(html, /href="\/senhorios"/);

  const subidas = entre(html, ">Subir a renda<", ">Fim do contrato<");
  assert.match(subidas, /Já pode sair/);
  assert.match(subidas, /Enviar até 22\/11\/2026/);
  assert.match(subidas, /Tem rendas em atraso/);
  assert.match(subidas, /de 500 €/);
  assert.match(subidas, /510,?[\s\S]*\/mês/);
  assert.match(subidas, /Gerar as 3 cartas/);
  const pedidas = props.GerarSubidas.href.split("?c=")[1].split(",");
  assert.deepEqual([...pedidas].sort(), [ID(2), ID(3), ID(4)], "só as que entram no ficheiro");
  assert.equal(props.GerarSubidas.chaves.length, 3);
  pedidas.forEach((id, i) => assert.ok(props.GerarSubidas.chaves[i].includes(id), "marca exatamente as que pede"));
  assert.match(subidas, /Ficam de fora 2: 2 com rendas em atraso\./);

  const fim = entre(html, ">Fim do contrato<");
  assert.match(fim, /30\/06\/2027/);
  assert.ok(fim.includes(`/cartas/oposicao/${ID(2)}`) && !fim.includes(ID(3)), "só termos por vir");

  cenario({ admin: false });
  assert.doesNotMatch(await lista(), /href="\/senhorios"/, "Senhorios é só de admin");

  cenario({ desde: "2026-08-01" });
  html = await lista();
  assert.ok(html.includes(`href="/cartas/interpelacao/${ID(1)}"`));
  const chave = chaveDaCartaDeCobranca("resolucao", devedores(E.contexto.snap)[0].contratos[0]);
  E.contexto.raw.insightState = [{ kind: "prazo", subject: chave, dismissed_at: "2026-11-12T10:00:00Z" }];
  refazer();
  html = await lista();
  assert.match(entre(html, ">Cobrança<", ">Subir a renda<"), /Já geradas 1[\s\S]*Gerada a 12\/11\/2026/);
  assert.ok(html.includes(`href="/cartas/resolucao/${ID(1)}"`), "a gerada abre a carta gerada");

  E.contexto = E.ensaio(false, true);
  html = await lista();
  assert.match(html, /Tudo em dia[\s\S]*Sem cartas disponíveis/);
  assert.doesNotMatch(html, /Subir a renda|Fim do contrato|Falta a morada/);
}

function verificarConjunto() {
  const s = (contratoId, extra) => ({ contratoId, chaveFeito: `k${contratoId}`, emAtraso: false, semRecibosDesde: null, ...extra });
  const r = conjuntoDeSubidas([s("1"), s("2"), s("3", { emAtraso: true, semRecibosDesde: "2026-08-01" }),
    s("4", { semRecibosDesde: "2026-08-01" }), s("5"), s("6")], new Map([["k6", "2026-11-01"]]), (id) => id === "5");
  assert.deepEqual(r.incluidas.map((x) => x.contratoId), ["1", "2"]);
  assert.equal(r.fora, "Ficam de fora 3: 1 com rendas em atraso, 1 por confirmar, 1 sem senhorio.");
  assert.equal(conjuntoDeSubidas([s("1")], new Map(), () => false).fora, null);
}

async function verificarPaginas() {
  cenario();
  let html = await subida(ID(1));
  assert.match(html, /‹ Cartas/);
  assert.match(html, /Ana Maria Exemplo Costa/, "nome completo do Portal");
  assert.match(html, /Tem rendas em atraso: 500 €/);
  assert.ok(html.includes(rotaDoInquilino("nome:joao silva")));
  assert.ok(html.indexOf("Falta a morada") < html.indexOf("<article"), "falta da morada no topo");
  assert.match(html, /<article[^>]*print:p-0 print:rounded-none/);
  assert.match(html, /Descarregar Word[\s\S]*Imprimir/);
  assert.equal(props.AcoesDaCarta.href, `/api/minuta/renda/${ID(1)}`);
  assert.ok(props.AcoesDaCarta.chaves.length === 1 && props.AcoesDaCarta.chaves[0].includes(ID(1)));
  assert.match(html, />Descarregar Word<[\s\S]*Imprimir/);
  assert.doesNotMatch(html, /bg-white|zinc-|Gerada a/);

  const s = cartaDeSubida({ ...E.contexto, completos: new Map() }, ID(1));
  assert.equal(s.chaveFeito, rendasBaratas(E.contexto.snap).cartas.find((c) => c.contratoId === ID(1)).chaveFeito,
    "a mesma chave do Calendário");
  E.contexto.raw.insightState = [{ kind: "prazo", subject: s.chaveFeito, dismissed_at: "2026-11-12T10:00:00Z" }];
  refazer();
  assert.match(await subida(ID(1)), /Gerada a 12\/11\/2026[\s\S]*Desfazer/);
  assert.match(entre(await lista(), ">Subir a renda<", ">Fim do contrato<"), /Já geradas 1/);
  E.contexto.admin = false;
  assert.doesNotMatch(await subida(ID(1)), /Desfazer/);

  assert.match(await subida("nao-existe"), /‹ Cartas[\s\S]*não existe ou foi removido/);

  cenario();
  html = await carta("lembrete", ID(1));
  assert.match(html, /Outras cartas/);
  assert.ok(html.includes(`/cartas/acordo/${ID(1)}`) && !html.includes("/cartas/resolucao/"));
  cenario({ desde: "2026-08-01" });
  html = await carta("interpelacao", ID(1));
  assert.ok(html.includes(`/cartas/resolucao/${ID(1)}`), "resolução a um toque");
  assert.doesNotMatch(await carta("oposicao", ID(2)), /Outras cartas/);
  for (const tipo of ["revogacao", "cessao"]) assert.doesNotMatch(await carta(tipo, ID(1)), /Gerada a|Outras cartas/);

  cenario();
  const raw = E.contexto.raw;
  raw.payments = raw.paymentsRecentes = raw.payments.filter((p) => p.contract_id !== ID(2) || p.ref_month <= "2026-07-01");
  raw.receiptsRecentes = [[ID(2), "a", "2026-07-02"], [ID(3), "b", "2026-11-05"]].map(([contract_id, landlord_id, issue_date]) =>
    ({ contract_id, landlord_id, issue_date, ref_month: `${issue_date.slice(0, 7)}-01`, amount: 500 }));
  refazer();
  assert.match(await subida(ID(2)), /Sem recibos desde ago 2026\. Confirma se a renda já subiu\./i);
  assert.match(await lista(), /Confirmar primeiro: sem recibos desde ago 2026/i);
}

async function verificarMarca() {
  const ok = async () => ({ ok: true }), falha = async () => ({ ok: false, error: "x" });
  const rebenta = async () => { throw new Error("rede"); };
  const nunca = async () => assert.fail("quem não é admin não marca");
  const FALHOU = "A carta saiu, mas não ficou marcada.";
  assert.equal(await marcarCartas(["k"], false, nunca), "");
  assert.equal(await marcarCartas([], true, nunca), "");
  assert.equal(await marcarCartas(["k"], true, ok), "");
  assert.equal(await marcarCartas(["k"], true, falha), FALHOU);
  assert.equal(await marcarCartas(["k"], true, rebenta), FALHOU);
}

async function verificarRotas() {
  const { GET } = require("../../app/api/minuta/subidas/route.ts");
  const pedir = (c) => GET(new Request(`http://ensaio/api/minuta/subidas?c=${c}`));
  cenario();
  const res = await pedir([ID(1), ID(2), ID(3)].join(","));
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-disposition"), /\.docx/);
  const docx = Buffer.from(await res.arrayBuffer()).toString("utf8");
  assert.equal(docx.split("<w:pageBreakBefore/>").length - 1, 2, "N-1 quebras de página");
  assert.match(docx, /Ana Maria Exemplo Costa/);
  for (const mau of ["", "c1", `${ID(1)},${ID(1)}`, `${ID(1)},`, Array(201).fill(ID(1)).join(",")]) {
    assert.equal((await pedir(mau)).status, 400, mau.slice(0, 40));
  }
  assert.equal((await pedir(`${ID(1)},${ID(9)}`)).status, 409);
  // Só conta como saída (e só então se marca) se vier mesmo um Word.
  const word = await obterWord("x", () => pedir(ID(1)));
  assert.match(word.nome, /\.docx$/);
  assert.ok(word.blob.size > 1000);
  assert.equal(await obterWord("x", () => pedir(ID(9))), null, "409 não é carta");
  assert.equal(await obterWord("x", async () => new Response("<html>", { headers: { "content-type": "text/html" } })), null);
  assert.equal(await obterWord("x", async () => { throw new Error("rede"); }), null);
  E.contexto.semSessao = true;
  assert.equal((await pedir(ID(1))).status, 403);
  E.contexto.semSessao = false;

  const um = require("../../app/api/minuta/[tipo]/[contractId]/route.ts");
  const obter = (tipo, id) => um.GET(new Request(`http://ensaio/api/minuta/${tipo}/${id}`),
    { params: Promise.resolve({ tipo, contractId: id }) });
  for (const tipo of ["renda", "cessao", "revogacao", "lembrete"]) assert.equal((await obter(tipo, ID(1))).status, 200, tipo);
  assert.equal((await obter("renda", ID(9))).status, 404);
  E.contexto.raw.coefficients = [];
  refazer();
  const sem = await obter("renda", ID(1));
  assert.equal(sem.headers.get("location"), `http://ensaio/carta/${ID(1)}`);
  E.contexto.raw.owners = [];
  refazer();
  assert.equal((await obter("cessao", ID(1))).status, 409);
  assert.equal(marcadas.length, 0, "nem o GET nem a página marcam");
}

verificarConjunto();
verificarLista().then(verificarPaginas).then(verificarMarca).then(verificarRotas)
  .then(() => console.log("OK: Cartas, lista, subidas, carta, marca e .docx (SSR sintético)."))
  .catch((erro) => { console.error(erro); process.exitCode = 1; });
