import assert from "node:assert/strict";
import { contagemDeEstados, contratoNoArquivo, diaHabitual, listaDeMeses, partilharTexto, recebidoNaTira, resumoParaPartilhar } from "./dados";

const hoje = "2026-11-13";
assert.equal(diaHabitual([], hoje), null);
assert.equal(diaHabitual(["2026-11-05", "2026-10-15", "2026-09-09"], hoje), 9);
assert.equal(diaHabitual(["2026-11-05", "2026-10-10"], hoje), 8);
assert.equal(diaHabitual(["2026-11-18", "2026-10-19"], "2026-11-20"), 19);
assert.equal(diaHabitual([null, "2025-11-01", "2026-11-14", "2026-02-30"], hoje), null);
assert.equal(diaHabitual(["2025-12-02", "2026-11-12"], hoje), 7);
console.log("inquilino/dados.check.ts: OK (mediana, janela, datas e ausência de dados)");

// N.º 18 e 3: recebido só nos meses da tira, contagens por extenso e meses por esclarecer.
const tira = [{ chave: "2025-12-01", estado: "pago" }, { chave: "2026-01-01", estado: "por_esclarecer" },
  { chave: "2026-02-01", estado: "pago" }, { chave: "2026-03-01", estado: "atraso" }, { chave: "2026-04-01", estado: "fora" }] as const;
const pago = (contract_id: string, ref_month: string, amount: number) => ({ contract_id, ref_month, amount });
assert.equal(recebidoNaTira([pago("c1", "2025-12-01", 100.1), pago("c2", "2026-02-01", 200.2), pago("c1", "2026-05-01", 999),
  pago("outro", "2026-02-01", 999)], ["c1", "c2"], [...tira]), 300.3, "a renda adiantada e a de outros não entram");
assert.equal(contagemDeEstados([...tira]), "2 pagos · 1 em atraso · 1 por esclarecer");
assert.equal(contagemDeEstados([{ chave: "2026-01-01", estado: "pago" }]), "1 pago");
assert.equal(contagemDeEstados([{ chave: "2026-01-01", estado: "fora" }]), "");
assert.equal(listaDeMeses(["2026-03-01"]), "mar 2026");
assert.equal(listaDeMeses(["2026-03-01", "2026-04-01"]), "mar e abr 2026");
assert.equal(listaDeMeses(["2025-11-01", "2025-12-01", "2026-01-01"]), "nov, dez 2025 e jan 2026");

// N.º 31: o texto partilhado.
const base = { nome: "Ana Ensaio", fracoes: ["Rua do Ensaio 1"], estado: "em_atraso" as const, valorEmAtraso: 1000,
  mesesEmFalta: ["2026-10-01", "2026-11-01"], ultimoMesPago: "2026-09-01", rendaMensal: 500, tira: [...tira] };
const atraso = resumoParaPartilhar({ ...base, nif: "123456789", chave: "nif:123456789" } as typeof base, "2026-12-28").replace(/\s/g, " ");
assert.match(atraso, /Ana Ensaio[\s\S]*Rua do Ensaio 1[\s\S]*Em atraso: 1 ?000 €, 2 meses \(out e nov 2026\)/);
assert.match(atraso, /Renda: 500 € por mês[\s\S]*Por esclarecer: jan 2026[\s\S]*28\/12\/2026/);
assert.doesNotMatch(atraso, /123456789|NIF|http|\/inquilinos/);
assert.match(resumoParaPartilhar({ ...base, estado: "por_receber", ultimoMesPago: "2026-11-01", tira: [] }, "2026-12-28"),
  /Em dia, último mês pago: nov 2026/);
assert.match(resumoParaPartilhar({ ...base, estado: "sem_informacao", ultimoMesPago: "2026-08-01", tira: [] }, "2026-12-28"),
  /Sem informação, último mês pago: ago 2026/);

// N.º 37: todos os ramos.
const prop = { matriz_article: "1-U-1-A" };
const doc = (nome: string, extra = {}) => ({ escopo: "1-U-1-A", nome, url: `https://ensaio/${nome}`, ...extra });
const c = (pf_contract_no: string | null) => ({ pf_contract_no });
const ver = (docs: ReturnType<typeof doc>[] | null, pf: string | null, n = 1, p: { matriz_article: string | null } = prop) =>
  contratoNoArquivo(docs, c(pf), p, Array.from({ length: n }, () => c(null)));
assert.deepEqual(ver([doc("contrato_123.pdf"), doc("contrato_1234.pdf")], "123", 2),
  { tipo: "abrir", url: "https://ensaio/contrato_123.pdf" }, "123 não casa com 1234");
assert.equal(ver([doc("contrato_1234.pdf")], "123", 2).tipo, "ver", "outro número e fração com dois contratos");
assert.equal(ver([doc("contrato.pdf")], null).tipo, "abrir", "um documento e um contrato");
assert.equal(ver([doc("contrato.pdf")], null, 2).tipo, "ver");
assert.equal(ver([doc("contrato.pdf"), doc("arrendamento.pdf")], null).tipo, "ver");
assert.equal(ver([doc("contrato_123.pdf"), doc("contrato_123-2.pdf")], "123").tipo, "ver");
assert.equal(ver([doc("minuta_contrato.pdf"), doc("carta_oposicao_contrato.pdf"), doc("caderneta.pdf"),
  doc("contrato.pdf", { escopo: "geral" })], null).tipo, "sem");
assert.equal(ver([doc("contrato_Ana_Cartaxo.pdf")], null).tipo, "abrir", "um apelido não é uma carta");
for (const matriz_article of [null, "  "]) assert.equal(ver([doc("contrato.pdf", { escopo: "geral" })], null, 1, { matriz_article }).tipo, "sem");
assert.equal(ver(null, "123").tipo, "indisponivel");
assert.equal(ver([doc("contrato.pdf", { url: null })], null).tipo, "indisponivel");

// N.º 31: os quatro desfechos de partilhar.
void (async () => {
  const falha = (name: string) => async () => { throw Object.assign(new Error(name), { name }); };
  const copia = async () => {};
  assert.equal(await partilharTexto({ share: copia }, "t", "x"), "partilhado");
  assert.equal(await partilharTexto({ share: falha("AbortError"), clipboard: { writeText: falha("Nunca") } }, "t", "x"), "cancelado");
  assert.equal(await partilharTexto({ share: falha("NotAllowedError"), clipboard: { writeText: copia } }, "t", "x"), "copiado");
  assert.equal(await partilharTexto({ clipboard: { writeText: copia } }, "t", "x"), "copiado");
  assert.equal(await partilharTexto({}, "t", "x"), "mostrar");
})().catch((erro) => { console.error(erro); process.exit(1); });
