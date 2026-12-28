// Self-check da Saúde dos dados. Corre com `npm run check`.
// Mesmo espírito do arrears.check.ts: sem framework, só os casos que, se se partirem num
// refactor, transformam a página num alarme falso (ou pior, num silêncio falso).
import assert from "node:assert/strict";
import { computeHealth, groupByKind, overlaps, KIND_LABEL, KIND_ORDER, type HealthInput } from "./health";
import type { ArrearsRow } from "./arrears";
import type { Contract, Property, PropertyOwner } from "./types";

function property(id: string, over: Partial<Property> = {}): Property {
  return {
    id, name: `Fração ${id}`, address: null, postal_code: null, municipality: null,
    parish: null, dicofre: "110501", typology: "T2", area_m2: 80, vpt: 50000,
    vpt_year: 2020, matriz_article: null, status: "arrendado", notes: null, ...over,
  };
}

function contract(id: string, over: Partial<Contract> = {}): Contract {
  return {
    id, property_id: "p1", tenant_name: `Inquilino ${id}`, tenant_nif: "123456789",
    pf_contract_no: null, start_date: "2020-01-01", end_date: null, rent: 500,
    due_day: 1, status: "ativo", notes: null, ...over,
  };
}

function arrearsRow(over: Partial<ArrearsRow> = {}): ArrearsRow {
  return {
    contractId: "c1", propertyId: "p1", tenantName: "Inquilino", pfContractNo: null,
    rent: 500, startDate: "2020-01-01", lastPaidMonth: "2026-06-01", expectedRent: 500,
    stale: false, streak: 0, semHistorico: false, cadence: null, severity: "ok",
    debt: 0, missed12: 0, months24: [], ...over,
  };
}

function run(over: Partial<HealthInput> = {}) {
  return computeHealth({
    properties: [property("p1")], contracts: [], owners: [], arrears: [],
    orphanReceipts: 0, today: "2026-07-23", ...over,
  });
}

// A) Carteira sã não inventa avisos.
{
  assert.equal(run().length, 0, "carteira completa e coerente não gera anomalias");
}

// B) Contrato-zombie: o `stale` vem de computeArrears, não é recalculado aqui.
{
  const issues = run({ arrears: [arrearsRow({ stale: true, streak: 57 })] });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "contrato_zombie");
  assert.equal(issues[0].severity, "erro");
}

// C) Retenção na fonte (600 contratado, 450 recebido = -25%) aparece como AVISO, não como
// erro — é a causa legítima mais comum e não pode ser apresentada como dado corrompido.
{
  const issues = run({ arrears: [arrearsRow({ rent: 600, expectedRent: 450 })] });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "renda_desalinhada");
  assert.equal(issues[0].severity, "aviso");
  assert.ok(
    !issues[0].detail.includes("os recibos mostram"),
    "o numero comparado vem dos PAGAMENTOS (cash liquido), nao dos recibos — dizer 'recibos' era falso",
  );
}

// C3) REGRESSÃO (2026-07-30, caso Tevisil): uma ATUALIZAÇÃO DE RENDA real não pode disparar
// este aviso. O `expectedRent` dos Atrasos é `min(renda, mediana dos pagamentos)` de uma
// janela: quando a renda sobe, a janela ainda tem meses ao valor antigo e a mediana fica lá
// meses a fio. Com o limiar antigo de 1 EUR absoluto, os 7 EUR de subida (357 vs 350, 2%)
// davam um aviso a afirmar que "os recibos mostram 350" — quando os recibos mostravam 357.
// O limiar passou a ser relativo, o mesmo DESALINHAMENTO_MIN de lib/rent.ts.
{
  const semAviso = run({ arrears: [arrearsRow({ rent: 357, expectedRent: 350 })] });
  assert.equal(
    semAviso.filter((i) => i.kind === "renda_desalinhada").length,
    0,
    "2% e a atualizacao anual a chegar aos pagamentos, nao um desalinhamento",
  );
  // E a retenção continua a passar: 25% está muito acima dos 5%.
  const comAviso = run({ arrears: [arrearsRow({ rent: 357, expectedRent: 268 })] });
  assert.equal(comAviso.filter((i) => i.kind === "renda_desalinhada").length, 1);
}

// C4) REGRESSÃO (2026-07-30, retenção na fonte): quando os RECIBOS confirmam a renda do
// contrato, a diferença entre o contrato e o cash é retenção (imposto entregue por conta do
// senhorio) ou um mês parcial — não é anomalia nenhuma. Eram as 4 linhas que sobravam na
// carteira real, todas de inquilinos-empresa (Lote 2D 600->450, Garagem 50->37,50).
{
  const comRecibos = run({
    arrears: [arrearsRow({ rent: 600, expectedRent: 450 })],
    rendaObservada: { c1: { valor: 600, vezes: 12 } },
  });
  assert.equal(
    comRecibos.filter((i) => i.kind === "renda_desalinhada").length,
    0,
    "recibos a 600 confirmam o contrato: os 450 de cash sao retencao, nao desalinhamento",
  );

  // Mas se os recibos TAMBÉM ficam abaixo, o aviso mantém-se: aí faturou-se a menos.
  const recibosTambemAbaixo = run({
    arrears: [arrearsRow({ rent: 600, expectedRent: 450 })],
    rendaObservada: { c1: { valor: 450, vezes: 12 } },
  });
  assert.equal(recibosTambemAbaixo.filter((i) => i.kind === "renda_desalinhada").length, 1);

  // Um único mês de recibos não prova nada (REPETICOES_MIN): o aviso não pode ser calado
  // por uma amostra de um.
  const provaFraca = run({
    arrears: [arrearsRow({ rent: 600, expectedRent: 450 })],
    rendaObservada: { c1: { valor: 600, vezes: 1 } },
  });
  assert.equal(provaFraca.filter((i) => i.kind === "renda_desalinhada").length, 1);
}

// C2) Contrato sem histórico de pagamentos não pode gerar desalinhamento (não há com que comparar).
{
  const issues = run({ arrears: [arrearsRow({ rent: 600, expectedRent: 600, semHistorico: true })] });
  assert.equal(issues.length, 0);
}

// D) Sobreposição: só conta entre contratos ATIVOS. O passado não se "fecha com data de
// fim" — já está fechado — e a carteira real tinha duas linhas falsas, ambas entre
// cessados (2026-07-30).
{
  assert.equal(overlaps("2020-01-01", "2023-12-31", "2024-01-01", null), false);
  assert.equal(overlaps("2020-01-01", null, "2024-01-01", null), true);
  const ok = run({
    contracts: [
      contract("a", { start_date: "2020-01-01", end_date: "2023-12-31", status: "cessado" }),
      contract("b", { start_date: "2024-01-01" }),
    ],
  });
  assert.equal(ok.length, 0, "sucessão normal de inquilinos não é anomalia");

  const doisCessados = run({
    contracts: [
      contract("a", { start_date: "2015-01-01", end_date: "2018-09-30", status: "cessado" }),
      contract("b", { start_date: "2015-01-01", end_date: "2015-12-31", status: "cessado" }),
    ],
  });
  assert.equal(doisCessados.length, 0, "dois contratos ja cessados que coincidiram no passado nao sao acionaveis");

  const bad = run({
    contracts: [contract("a"), contract("b", { start_date: "2024-01-01" })],
  });
  assert.equal(bad.length, 1);
  assert.equal(bad[0].kind, "contratos_sobrepostos");
  assert.ok(
    bad[0].detail.includes("Inquilino b"),
    "a mensagem tem de nomear o mais recente, que e o que a app usa",
  );

  const futuro = run({ contracts: [contract("a"), contract("b", { start_date: "2099-01-01" })] });
  assert.equal(futuro.length, 1);
  assert.match(futuro[0].detail, /^Inquilino b tem contrato a partir de 01\/01\/2099/i);
  assert.doesNotMatch(futuro[0].detail, /Cessado/, "um contrato futuro nao manda cessar ninguem");
}

// E) Quotas: só as frações COM quotas registadas são avaliadas (as sem quotas ainda não
// foram preenchidas — isso é ficha incompleta, não um erro de compropriedade).
// Falta de quota é "a completar" (o comproprietário pode ser de fora da família, e o
// tio ainda não está na base); EXCESSO é que é erro — aí distribui-se o que não existe.
{
  const half: PropertyOwner[] = [{ property_id: "p1", landlord_id: "l1", quota: 50 }];
  const issues = run({ owners: half });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "quotas");
  assert.equal(issues[0].severity, "info", "metade registada e conhecimento incompleto, nao erro");

  const excesso = run({
    owners: [
      { property_id: "p1", landlord_id: "l1", quota: 50 },
      { property_id: "p1", landlord_id: "l2", quota: 70 },
    ],
  });
  assert.equal(excesso.length, 1);
  assert.equal(excesso[0].severity, "erro", "120% distribui patrimonio que nao existe");

  const full: PropertyOwner[] = [
    { property_id: "p1", landlord_id: "l1", quota: 50 },
    { property_id: "p1", landlord_id: "l2", quota: 50 },
  ];
  assert.equal(run({ owners: full }).length, 0);
  assert.equal(run({ owners: [] }).length, 0, "sem quotas registadas não é erro de quotas");
}

// F) Ficha incompleta lista os campos em falta e fica em "info" (não estraga contas).
{
  const issues = run({ properties: [property("p1", { area_m2: null, dicofre: null })] });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].severity, "info");
  assert.match(issues[0].detail, /área/);
  assert.match(issues[0].detail, /freguesia/);
}

// G) Agrupamento respeita a ordem de gravidade (erros antes de info).
{
  const issues = run({
    arrears: [arrearsRow({ stale: true, streak: 30 })],
    properties: [property("p1", { vpt: null })],
  });
  const kinds = groupByKind(issues).map(([k]) => k);
  assert.deepEqual(kinds, ["contrato_zombie", "ficha_incompleta"]);
}

// I) Terreno/vendido (P0-2c): nenhum check dispara para estas frações, mesmo com dados
// que noutra fração dariam erro (contrato-zombie, renda inválida, ficha incompleta).
{
  const terreno = property("p1", {
    status: "terreno", area_m2: null, typology: null, dicofre: null, vpt: null,
  });
  const issuesTerreno = run({
    properties: [terreno],
    contracts: [contract("c1", { rent: 0 })],
    arrears: [arrearsRow({ stale: true, streak: 40 })],
    owners: [{ property_id: "p1", landlord_id: "l1", quota: 33 }],
  });
  assert.equal(issuesTerreno.length, 0, "terreno não gera nenhuma anomalia");

  const vendido = property("p1", { status: "vendido" });
  const issuesVendido = run({
    properties: [vendido],
    contracts: [contract("c1", { rent: 0, end_date: "2020-01-01" })],
    arrears: [arrearsRow({ stale: true, streak: 40 })],
    owners: [{ property_id: "p1", landlord_id: "l1", quota: 50 }],
  });
  assert.equal(issuesVendido.length, 0, "vendido não gera nenhuma anomalia");

  // Uma fração normal ao lado continua a ser avaliada normalmente.
  const mixed = run({
    properties: [terreno, property("p2", { status: "arrendado", area_m2: null, typology: null, dicofre: null, vpt: null })],
    contracts: [],
    arrears: [],
  });
  assert.equal(mixed.length, 1);
  assert.equal(mixed[0].kind, "ficha_incompleta");
  assert.equal(mixed[0].title, "Fração p2");
}

// H) Contrato ativo com data de fim já passada (P2-8) — aviso, não erro (pode ser esquecimento
//    de renovação, não necessariamente um contrato morto).
{
  const issues = run({
    properties: [property("p1", { area_m2: 80, typology: "T2", dicofre: "110501", vpt: 50000 })],
    contracts: [contract("c1", { end_date: "2026-01-01" })],
  });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "contrato_expirado");
  assert.equal(issues[0].severity, "aviso");
}
{
  // Fim no futuro, ou já cessado, não gera aviso.
  const futuro = run({
    properties: [property("p1", { area_m2: 80, typology: "T2", dicofre: "110501", vpt: 50000 })],
    contracts: [contract("c1", { end_date: "2030-01-01" })],
  });
  assert.equal(futuro.length, 0);
  const cessado = run({
    properties: [property("p1", { area_m2: 80, typology: "T2", dicofre: "110501", vpt: 50000 })],
    contracts: [contract("c1", { end_date: "2026-01-01", status: "cessado" })],
  });
  assert.equal(cessado.length, 0);
}

// J — renda BAIXA demais face aos recibos. Este erro era INVISÍVEL: o `renda_desalinhada`
// só vê o recebido a ficar ABAIXO do contrato, porque a renda de referência dos Atrasos está
// limitada a min(rent, mediana). Caso real: 1825765 a 175 EUR quando 18 meses repetem 331.
{
  const issues = computeHealth({
    properties: [property("p1", { name: "Repeses First" })],
    contracts: [contract("c1", { property_id: "p1", rent: 175 })],
    owners: [],
    arrears: [],
    orphanReceipts: 0,
    rendaObservada: { c1: { valor: 331, vezes: 18 } },
    today: "2026-07-20",
  });
  const erro = issues.find((i) => i.kind === "renda_errada");
  assert.ok(erro, "renda 175 contra 331 nos recibos tem de dar erro");
  assert.equal(erro.severity, "erro");
  assert.ok(erro.detail.includes("156"), "diz quanto falta por mes");

  // E a atualizacao anual pelo coeficiente (~2%) NAO pode disparar: eram 19 dos 21
  // desvios da carteira real, e alertar sobre eles tornaria o aviso inutil.
  const semAlerta = computeHealth({
    properties: [property("p1", { name: "1ESQ" })],
    contracts: [contract("c1", { property_id: "p1", rent: 317 })],
    owners: [],
    arrears: [],
    orphanReceipts: 0,
    rendaObservada: { c1: { valor: 311, vezes: 12 } },
    today: "2026-07-20",
  });
  assert.equal(semAlerta.filter((i) => i.kind === "renda_errada").length, 0, "2% e o coeficiente");
}

console.log("health: casos OK (A, B, C, C2, C3, C4, D, E, F, G, H, I, J)");

assert.ok(run({ contracts: [contract("sem-nif", { tenant_nif: null })] }).some((i) => i.kind === "inquilino_incompleto"));
assert.ok(!run({ properties: [property("p1", { quota_remainder_kind: "externa" })], owners: [{ property_id: "p1", landlord_id: "l", quota: 50 }] }).some((i) => i.kind === "quotas"));

// K) TEXTOS (n.º 44): PT-PT sem calão, sem códigos nem datas ISO, em duas frases no máximo.
{
  const nomes = ["p1", "p2", "p3", "p4", "p5", "p6", "p7"];
  const todos = run({
    properties: nomes.map((id) => property(id, id === "p7" ? { area_m2: null, vpt: null } : {})),
    contracts: [
      contract("a", { property_id: "p1", tenant_name: "ANA DOS SANTOS", tenant_nif: null, term_kind: "desconhecido" }),
      contract("b", { property_id: "p1", tenant_name: "RUI MELO", start_date: "2024-02-01" }),
      contract("c", { property_id: "p2", end_date: "2026-01-15" }),
      contract("d", { property_id: "p3", rent: 0 }),
      contract("e", { property_id: "p4", rent: 175 }),
      contract("f", { property_id: "p5", rent: 1400 }),
    ],
    arrears: [
      arrearsRow({ contractId: "z", propertyId: "p6", tenantName: "EVA LUZ", stale: true, streak: 1 }),
      arrearsRow({ contractId: "g", propertyId: "p6", rent: 1600, expectedRent: 1200 }),
    ],
    owners: [
      { property_id: "p1", landlord_id: "l1", quota: 66.7 },
      { property_id: "p2", landlord_id: "l1", quota: 120 },
    ],
    rendaObservada: { e: { valor: 1331, vezes: 18 }, f: { valor: 1100, vezes: 12 } },
    orphanReceipts: 1,
  });
  assert.deepEqual(groupByKind(todos).map(([k]) => k), KIND_ORDER, "a varredura tem de cobrir todos os tipos");
  for (const i of todos) {
    const texto = `${i.title} ${i.detail}`;
    assert.doesNotMatch(texto, /EUR|\d{4}-\d{2}|\/mes|tipica|dar baixa|dá baixa|órfão|zombie|snapshot|·|—|–/i, texto);
    assert.doesNotMatch(texto, /ANA DOS|RUI MELO|EVA LUZ/, "nomes com nomeProprio");
    assert.ok(i.detail.split(/[.!?](?=\s|$)/).filter((f) => f.trim()).length <= 2, `duas frases: ${i.detail}`);
  }
  const de = (kind: string) => todos.filter((i) => i.kind === kind).map((i) => i.detail).join(" ");
  assert.match(de("contrato_zombie"), /há 1 mês\./);
  assert.match(de("contrato_expirado"), /15\/01\/2026/);
  assert.match(de("renda_errada"), /1\s156,00\s€/);
  assert.match(de("quotas"), /120%/);
  assert.match(de("quotas"), /66,7%/);
  assert.match(de("quotas"), /33,3%/);
  assert.match(de("contratos_sobrepostos"), /Ana dos Santos/);
  const recibos = todos.find((i) => i.kind === "recibos_orfaos")!;
  assert.equal(recibos.title, "1 recibo");
  for (const rotulo of Object.values(KIND_LABEL)) assert.doesNotMatch(rotulo, /órfão|zombie|—/i);
}
