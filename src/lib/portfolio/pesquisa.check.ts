// Self-check de pesquisa.ts. Corre com `npm run check`. Dados inventados.
import assert from "node:assert/strict";
import { construirIndice, indiceDeDocumentos, normalizar, procurar } from "./pesquisa";
import { buildSnapshot } from "./snapshot";
import { linhasDeRendas } from "./rendas";
import { chaveDoInquilino, rotaDoInquilino } from "./inquilinos";
import { lastMonthsKeys } from "../format";
import type { Contract, Payment, Property } from "../types";

assert.equal(normalizar("  Rua das CAMÉLIAS, 1.º Esq. "), "rua das camelias, 1 esq");

function propriedade(id: string, name: string, matriz: string, status: Property["status"] = "arrendado"): Property {
  return {
    id, name, address: "RUA DAS CAMÉLIAS Nº: 88", postal_code: null, municipality: null, parish: null,
    dicofre: null, typology: "T2", area_m2: null, vpt: null, vpt_year: null, matriz_article: matriz,
    status, notes: null,
  };
}
function contrato(id: string, tenant: string, nif: string | null, rent = 500): Contract {
  return {
    id: `c-${id}`, property_id: id, tenant_name: tenant, tenant_nif: nif, pf_contract_no: null,
    start_date: "2020-01-01", end_date: null, rent, due_day: 1, status: "ativo", notes: null,
  };
}
function pagamentos(c: Contract, antesDe = "9999"): Payment[] {
  return lastMonthsKeys(24, "2026-11-01").filter((m) => m < antesDe).map((ref_month) => ({
    id: `${c.id}-${ref_month}`, contract_id: c.id, ref_month, amount: c.rent,
    received_date: `${ref_month.slice(0, 7)}-05`, method: "transferencia", source: "recibo", notes: null,
  }));
}

const properties = [
  propriedade("a", "1ESQ", "182341-U-10-A"),
  propriedade("b", "RCDIR", "182341-U-10-B"),
  propriedade("c", "Tevisil", "182341-U-20"),
  propriedade("d", "Casa Toneca", "182341-U-30"),
  propriedade("e", "2ESQ", "182341-U-10-C", "vago"),
  propriedade("f", "2DIR", "182341-U-10-D"),
  propriedade("g", "3ESQ", "182341-U-10-E"),
];
const anaA = contrato("a", "ANA SOUSA", "123456789");
const anaB = contrato("b", "ANA SOUSA", "123456789", 300);
const marta = contrato("c", "MARTA ISABEL DOS SANTOS OLIVEIRA", null);
const rui = contrato("d", "RUI SEM NOTÍCIAS", null);
const luis = contrato("g", "LUÍS DEVEDOR", null);
const contracts = [anaA, anaB, marta, rui, luis];
const pagos = [
  ...pagamentos(anaA, "2026-09-01"), ...pagamentos(anaB), ...pagamentos(marta),
  ...pagamentos(rui, "2025-08-01"), ...pagamentos(luis, "2026-10-01"),
];
const snap = buildSnapshot({
  properties, contracts, payments: pagos, paymentsRecentes: pagos, receiptsRecentes: [],
  receiptsThisMonth: [], landlords: [], owners: [], benchmarks: [], expenses: [],
  rentUpdates: [], coefficients: [], orphanReceipts: 0, insightState: [], historicoCarregado: true,
}, new Date("2026-11-13T12:00:00Z"));

const indice = construirIndice(snap);
const curto = (id: string) => snap.nomesCurtos[id];
const um = (q: string, tipo: string) => {
  const r = procurar(indice, q).filter((i) => i.tipo === tipo);
  assert.equal(r.length, 1, `"${q}" devia dar um resultado do tipo ${tipo}`);
  return r[0];
};

// A. Sem acentos, em qualquer ordem, e o prédio aparece antes das frações dele.
const camelias = procurar(indice, "camelias");
assert.equal(camelias[0].tipo, "predio");
assert.equal(camelias[0].titulo, "Camélias 88");
assert.equal(camelias[0].sub, "5 frações");
assert.deepEqual(camelias[0].estado, { texto: "2 em atraso", tom: "perda" });
assert.deepEqual(procurar(indice, "1 esq camélias").map((r) => r.tipo), ["fracao"]);
assert.equal(procurar(indice, "1 esq camélias")[0].titulo, curto("a"));

// B. Um inquilino com duas frações é UM resultado, com o valor de Rendas, e todos abrem a ficha.
const ana = um("ana sousa", "inquilino");
const linhaAna = linhasDeRendas(snap).find((l) => l.chave === chaveDoInquilino(anaA))!;
assert.equal(linhaAna.valorEmAtraso, 1000);
assert.equal(ana.titulo, "Ana Sousa");
assert.match(ana.sub, /^2 frações · NIF 123456789$/);
assert.equal(ana.href, rotaDoInquilino(chaveDoInquilino(anaA)));
assert.deepEqual(ana.estado, { texto: "Em atraso", tom: "perda", valor: linhaAna.valorEmAtraso, detalhe: "set, out" });
assert.equal(procurar(indice, "123456")[0].titulo, "Ana Sousa");
assert.equal(procurar(indice, "ana sousa").length, 1, "o nome do inquilino não traz também a casa");

// C. A fração mostra a dívida DELA; a que está em dia não diz "Em atraso".
const fracao = (id: string) => indice.find((i) => i.tipo === "fracao" && i.id === id)!;
assert.equal(fracao("a").estado?.valor, 1000);
assert.equal(fracao("a").estado?.tom, "perda");
assert.deepEqual(fracao("b").estado, { texto: "Pago", tom: "tinta" });
assert.equal(fracao("b").sub, "Ana Sousa");
assert.equal(fracao("b").href, ana.href);
assert.notEqual(fracao("a").id, fracao("b").id);
assert.deepEqual(fracao("c").estado, { texto: "Pago", tom: "tinta" });
assert.deepEqual(fracao("d").estado, { texto: "Sem informação", tom: "neutro" });
assert.equal(um("rui", "inquilino").estado?.texto, "Sem informação");
assert.equal(um("luis", "inquilino").estado?.detalhe, "out");

// Vaga não é o mesmo que ocupada sem contrato.
assert.deepEqual(fracao("e").estado, { texto: "Vaga", tom: "neutro" });
assert.deepEqual(fracao("f").estado, { texto: "Sem contrato", tom: "neutro" });
const propria = { ...snap, ativos: snap.ativos.map((x) =>
  x.property.id === "e" ? { ...x, property: { ...x.property, status: "outro" as const } } : x) };
assert.deepEqual(construirIndice(propria).find((i) => i.tipo === "fracao" && i.titulo === curto("e"))?.estado,
  { texto: "Uso próprio", tom: "neutro" });
assert.equal(fracao("e").href, "/fracoes/e");

// Título curto, procura pelo nome completo.
assert.equal(um("marta isabel santos", "inquilino").titulo, "Marta Oliveira");

// D. Nada para procurar, nada devolvido; o limite corta.
assert.equal(procurar(indice, "   ").length, 0);
assert.equal(procurar(indice, "camelias", 2).length, 2);

// E. Termos no início das palavras: "camelias 1" é o 1.º andar, não "o que tem um 1 algures".
assert.deepEqual(
  procurar(indice, "camelias 1").filter((r) => r.tipo === "fracao").map((r) => r.id),
  ["a"],
);

// F. Documentos: à parte, apontam para o arquivo da fração; o nome do ficheiro procura-se.
const docs = indiceDeDocumentos(snap, [
  { path: "182341-U-10-A__contrato_ana.pdf", escopo: "182341-U-10-A", nome: "contrato_ana.pdf" },
  { path: "182341-U-10-A__contrato_2.pdf", escopo: "182341-U-10-A", nome: "contrato_2.pdf" },
  { path: "geral__IRS_2025.pdf", escopo: "geral", nome: "IRS_2025.pdf" },
  { path: "999__planta_da_cave.pdf", escopo: "999", nome: "planta_da_cave.pdf" },
]);
assert.equal(indice.filter((i) => i.tipo === "documento").length, 0);
assert.deepEqual(docs.map((d) => d.titulo), ["Contrato", "Contrato", "IRS 2025", "Planta da cave"]);
assert.equal(docs[0].href, "/arquivo?fracao=a");
assert.equal(docs[0].sub, curto("a"));
assert.equal(new Set(docs.map((d) => d.id)).size, docs.length);
assert.deepEqual(docs.slice(2).map((d) => [d.href, d.sub]), [["/arquivo?fracao=geral", "Geral"], ["/arquivo?fracao=geral", "Artigo 999"]]);
assert.equal(procurar(docs, "ana")[0].id, docs[0].id);
assert.equal(procurar(docs, "2025")[0].titulo, "IRS 2025");
// Na mesma relevância, pessoas e casas antes de documentos.
assert.equal(procurar([...docs, ...indice], "camelias").at(-1)!.tipo, "documento");

// G. Artigo, morada e nome de ficheiro escritos como são.
const ids = (q: string, onde = indice) => procurar(onde, q).map((r) => r.id);
assert.ok(ids("182341-U-10-A").includes("a"));
assert.ok(ids("Rua das Camélias, 88").includes("a"));
assert.ok(ids("r/c", [{ ...indice[0], id: "rc", chave: normalizar("Ensaio R/c Dto.") }]).includes("rc"));
assert.deepEqual(ids("contrato_ana.pdf", docs), [docs[0].id]);

console.log("pesquisa.check.ts: OK (A, B, C, D, E, F, G)");
