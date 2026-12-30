// Self-check de irs.ts. Corre com `npm run check`.
import assert from "node:assert/strict";
import {
  AUTONOMOUS_RATE,
  IRS_BRACKETS_BY_YEAR,
  bracketsForYear,
  aimiExposure,
  aimiTax,
  anexoFRows,
  expenseShare,
  classifyUso,
  computeLandlordFiscalYear,
  parseMatriz,
  progressiveTax,
  receiptTotalsByProperty,
  reducedRateEligibility,
  taxaAutonoma,
  taxasAutonomas,
  usoDoContrato,
  yearsBetween,
} from "./irs";
import type { Contract, Property, PropertyOwner } from "./types";

// ---------- progressiveTax: casos calculados à mão ----------
const B2025 = IRS_BRACKETS_BY_YEAR[2025]!;
const B2026 = IRS_BRACKETS_BY_YEAR[2026]!;
{
  // Dentro do 1º escalão só: 8059 x 12,5% = 1007,375 -> 1007,38
  const t = progressiveTax(8_059, B2025);
  assert.equal(t, 1007.38, "1º escalão à mão");
}
{
  // 1º escalão completo (8059 x 12,5% = 1007,375) + fatia do 2º (1941 x 16% = 310,56)
  const t = progressiveTax(10_000, B2025);
  assert.equal(t, 1317.94, "englobamento à mão: 1007,375 + 310,56 = 1317,935 ~ 1317,94");
}
{
  // 2026 com o MESMO rendimento paga menos: limites subiram 3,51% e as taxas do 2º ao 5º
  // escalão desceram 0,3 p.p. 8342 x 12,5% = 1042,75 + (10000-8342=1658) x 15,7% = 260,306
  const t = progressiveTax(10_000, B2026);
  assert.equal(t, 1303.06, "englobamento 2026 à mão: 1042,75 + 260,306 = 1303,056 ~ 1303,06");
  assert.ok(t < progressiveTax(10_000, B2025), "2026 não pode ser mais caro que 2025 a igual rendimento");
}
assert.equal(progressiveTax(0, B2025), 0);
assert.equal(progressiveTax(-100, B2025), 0, "rendimento negativo -> imposto 0");

// ---------- bracketsForYear: cada ano fiscal com a SUA tabela ----------
assert.equal(bracketsForYear(2025).bracketsYear, 2025);
assert.equal(bracketsForYear(2026).bracketsYear, 2026);
assert.equal(bracketsForYear(2027).bracketsYear, 2026, "ano futuro sem OE: usa a tabela mais recente");
assert.equal(bracketsForYear(2020).bracketsYear, 2025, "ano anterior à tabela mais antiga: não rebenta");

// ---------- taxa autónoma 28%: caso calculado à mão ----------
{
  const autonomousTax = Math.round(5_000 * AUTONOMOUS_RATE * 100) / 100;
  assert.equal(autonomousTax, 1400, "5000 x 28% = 1400 à mão");
}

// ---------- computeLandlordFiscalYear ----------
{
  const owners: PropertyOwner[] = [{ property_id: "p1", landlord_id: "L1", quota: 50 }];
  const receipts = [
    // Emitido em 2025-01-05: conta TODO para o ano fiscal 2025 (ano de recebimento),
    // independentemente do mês da renda a que respeitasse originalmente.
    { property_id: "p1", amount: 3000, withholding: 500, issue_date: "2025-01-05" },
    // Emitido em 2024 -- armadilha: NÃO deve entrar no ano fiscal 2025.
    { property_id: "p1", amount: 200, withholding: 0, issue_date: "2024-12-20" },
  ];
  const expenses = [
    { property_id: "p1", landlord_id: null, origem: "registada" as const, category: "imi" as const, amount: 1200, expense_date: "2025-03-01" },
    { property_id: "p1", landlord_id: null, origem: "registada" as const, category: "condominio" as const, amount: 300, expense_date: "2025-04-01" },
    // "obras" é ambígua (conservação vs valorização) -> não deduz, fica "a confirmar".
    { property_id: "p1", landlord_id: null, origem: "registada" as const, category: "obras" as const, amount: 5_000, expense_date: "2025-05-01" },
    // seguro/financiamento: excluídos por completo (nem deduzidos nem "a confirmar").
    { property_id: "p1", landlord_id: null, origem: "registada" as const, category: "seguro" as const, amount: 400, expense_date: "2025-06-01" },
    { property_id: "p1", landlord_id: null, origem: "registada" as const, category: "financiamento" as const, amount: 800, expense_date: "2025-07-01" },
    // Ano errado -- não deve entrar no ano fiscal 2025.
    { property_id: "p1", landlord_id: null, origem: "registada" as const, category: "imi" as const, amount: 1_000, expense_date: "2024-05-01" },
  ];

  const r = computeLandlordFiscalYear("L1", 2025, owners, receipts, expenses);
  // B1: a renda ilíquida é `amount`, e SÓ `amount`. Somar-lhe a retenção contava-a
  // duas vezes. Antes desta correção esperava-se 1750 = (3000+500) x 50%.
  assert.equal(r.grossRent, 1500, "3000 x 50% -- o recibo de 2024 fica de fora");
  assert.equal(r.withholding, 250, "500 x 50%");
  assert.equal(r.deductibleExpenses, 750, "(1200 imi + 300 condominio) x 50%");
  assert.equal(r.toConfirmExpenses, 2_500, "5000 obras x 50% -- não deduzido, só listado");
  assert.equal(r.netIncome, 750, "1500 - 750");
  assert.equal(r.autonomousTax, 210, "750 x 28%");
  assert.equal(r.englobedTax, progressiveTax(750, B2025), "consistente com progressiveTax");
  assert.equal(r.englobedTax, 93.75, "750 x 12,5% (1º escalão só) à mão");
  assert.equal(r.bestRegime, "englobamento", "93,75 < 210");
  assert.equal(r.bestTax, 93.75);
}
{
  // B1, caso de regressão dedicado: a retenção NUNCA entra na renda ilíquida.
  // Este teste falharia com a versão anterior de receiptTotalsByProperty
  // (`amount + withholding` dava 1000 em vez de 800). Se alguém voltar a trocar a
  // semântica de receipts.amount, falha aqui e não no Anexo F de um cliente.
  const totais = receiptTotalsByProperty(
    [{ property_id: "p1", amount: 800, withholding: 200, issue_date: "2025-03-10" }],
    2025,
  );
  const t = totais.get("p1");
  assert.ok(t, "fração presente");
  assert.equal(t.grossRent, 800, "ilíquido = coluna Valor do recibo");
  assert.equal(t.withholding, 200, "retenção reportada à parte, como crédito");
  assert.equal(t.grossRent - t.withholding, 600, "líquido recebido = ilíquido - retenção");
}
{
  // Rendimento líquido elevado -> a taxa autónoma de 28% ganha ao englobamento.
  const owners: PropertyOwner[] = [{ property_id: "p1", landlord_id: "L1", quota: 100 }];
  const receipts = [{ property_id: "p1", amount: 100_000, withholding: 0, issue_date: "2025-06-01" }];
  const r = computeLandlordFiscalYear("L1", 2025, owners, receipts, []);
  assert.equal(r.netIncome, 100_000);
  assert.equal(r.autonomousTax, 28_000);
  assert.ok(r.englobedTax > r.autonomousTax, "escalões altos superam os 28%");
  assert.equal(r.bestRegime, "autonoma");
  assert.equal(r.bestTax, 28_000);
}
{
  // Despesas dedutíveis > rendas -> líquido nunca fica negativo.
  const owners: PropertyOwner[] = [{ property_id: "p1", landlord_id: "L1", quota: 100 }];
  const receipts = [{ property_id: "p1", amount: 500, withholding: 0, issue_date: "2025-01-01" }];
  const expenses = [{ property_id: "p1", landlord_id: null, origem: "registada" as const, category: "imi" as const, amount: 2_000, expense_date: "2025-01-01" }];
  const r = computeLandlordFiscalYear("L1", 2025, owners, receipts, expenses);
  assert.equal(r.netIncome, 0);
  assert.equal(r.autonomousTax, 0);
}

// ---------- V3 frente B: proveniência e titularidade das despesas ----------
// Três regras num só sítio (expenseTotalsByProperty). Se alguma se perder, o Anexo F
// passa a deduzir despesas que ninguém tem fatura para justificar.
{
  const owners: PropertyOwner[] = [
    { property_id: "p1", landlord_id: "PAI", quota: 50 },
    { property_id: "p1", landlord_id: "TIO", quota: 50 },
  ];
  const receipts = [{ property_id: "p1", amount: 4_000, withholding: 0, issue_date: "2025-01-05" }];
  const expenses = [
    // Conta da família: reparte-se pela quota (comportamento de sempre).
    { property_id: "p1", landlord_id: null, origem: "registada" as const, category: "imi" as const, amount: 200, expense_date: "2025-03-01" },
    // Declarada pelo Pai: JÁ é a parte dele, entra por inteiro.
    { property_id: "p1", landlord_id: "PAI", origem: "registada" as const, category: "condominio" as const, amount: 130, expense_date: "2025-04-01" },
    // Espelhada para o Tio a partir do Pai: serve a carteira, nunca o fisco.
    { property_id: "p1", landlord_id: "TIO", origem: "espelhada" as const, category: "condominio" as const, amount: 130, expense_date: "2025-04-01" },
  ];

  const pai = computeLandlordFiscalYear("PAI", 2025, owners, receipts, expenses);
  assert.equal(pai.deductibleExpenses, 230, "100 (IMI 200 x 50%) + 130 (condomínio dele, por inteiro)");

  const tio = computeLandlordFiscalYear("TIO", 2025, owners, receipts, expenses);
  assert.equal(tio.deductibleExpenses, 100, "só o IMI da família x 50%: a espelhada não deduz");

  const propertiesById = new Map<string, Pick<Property, "id" | "matriz_article" | "typology">>([
    ["p1", { id: "p1", matriz_article: "182341-U-2381-K", typology: "T2" }],
  ]);
  const contratos = [{ id: "c1", property_id: "p1", pf_contract_no: "1", start_date: "2020-01-01", rent: 400 }];
  const linhasTio = anexoFRows("TIO", 2025, owners, contratos, propertiesById, receipts, expenses, "2026-01-01");
  assert.equal(linhasTio[0].condominio, 0, "a linha espelhada do Tio não chega ao Anexo F");
  const linhasPai = anexoFRows("PAI", 2025, owners, contratos, propertiesById, receipts, expenses, "2026-01-01");
  assert.equal(linhasPai[0].condominio, 130, "o Pai declara o que pagou, sem voltar a dividir por 2");
  assert.equal(linhasPai[0].imi, 100, "o IMI da família continua repartido pela quota");
}

// expenseShare: a MESMA regra serve o Anexo F e a página de Senhorios, e só difere no
// filtro fiscal. Se as duas divergirem, o Ilídio vê uma despesa na carteira que o Anexo F
// dele não conhece — ou, pior, o dobro do que pagou (era o bug de /senhorios, que somava o
// valor inteiro da fracção à linha de cada co-titular).
{
  const daFamilia = { property_id: "p1", landlord_id: null, origem: "registada" as const,
    category: "imi" as const, amount: 200, expense_date: "2025-03-01" };
  const doPai = { ...daFamilia, landlord_id: "PAI", category: "condominio" as const, amount: 130 };
  const espelhadaDoTio = { ...doPai, landlord_id: "TIO", origem: "espelhada" as const };

  // Conta da família: reparte-se pela quota, em ambos os consumidores.
  assert.equal(expenseShare(daFamilia, "PAI", 50, { apenasRegistadas: true }), 100);
  assert.equal(expenseShare(daFamilia, "PAI", 50, { apenasRegistadas: false }), 100);
  // Linha do próprio: é JÁ a parte dele, entra inteira e não se volta a dividir por 2.
  assert.equal(expenseShare(doPai, "PAI", 50, { apenasRegistadas: true }), 130);
  // Linha de outro senhorio: nunca é dele.
  assert.equal(expenseShare(doPai, "TIO", 50, { apenasRegistadas: false }), 0);
  // Espelhada: fora do fisco, dentro da análise de carteira. É a única diferença entre os
  // dois consumidores, e é a decisão do utilizador de 2026-07-26.
  assert.equal(expenseShare(espelhadaDoTio, "TIO", 50, { apenasRegistadas: true }), 0);
  assert.equal(expenseShare(espelhadaDoTio, "TIO", 50, { apenasRegistadas: false }), 130);
  // Não titular da fracção: a conta da família não lhe toca.
  assert.equal(expenseShare(daFamilia, "ESTRANHO", undefined, { apenasRegistadas: false }), 0);
  // Quota de 100%: a conta da família é toda dele, e o resultado não pode duplicar.
  assert.equal(expenseShare(daFamilia, "PAI", 100, { apenasRegistadas: true }), 200);
}

// ---------- classifyUso ----------
assert.equal(classifyUso("T2"), "habitacao");
assert.equal(classifyUso("t0"), "habitacao");
assert.equal(classifyUso("Habitação"), "habitacao");
assert.equal(classifyUso("Loja"), "comercial");
assert.equal(classifyUso("Garagem"), "comercial");
assert.equal(classifyUso("Armazém"), "comercial");
assert.equal(classifyUso(""), "a_confirmar");
assert.equal(classifyUso(null), "a_confirmar");
assert.equal(classifyUso("Misto"), "a_confirmar");

// ---------- yearsBetween ----------
assert.equal(yearsBetween("2021-01-01", "2026-01-01"), 5, "5 anos exatos");
assert.equal(yearsBetween("2021-01-02", "2026-01-01"), 4, "falta 1 dia para os 5 anos");
assert.equal(yearsBetween("2016-01-01", "2026-01-01"), 10);
assert.equal(yearsBetween("2006-01-01", "2026-01-01"), 20);

// ---------- reducedRateEligibility (P2-7) ----------
// A duração é a do PRAZO do contrato (início → fim previsto), não os anos decorridos.
type ContratoArt72 = Pick<Contract, "id" | "property_id" | "start_date" | "rent" | "term_kind" | "expected_end_date">;
const comPrazo = (id: string, inicio: string, fim: string, rent = 500): ContratoArt72 => ({
  id, property_id: "p1", start_date: inicio, rent, term_kind: "prazo_certo", expected_end_date: fim,
});
{
  // Prazo de exatamente 5 anos -> 15%.
  const r = reducedRateEligibility(comPrazo("c1", "2021-01-01", "2026-01-01"), "T2", 100, "2026-01-01");
  assert.equal(r.durationYears, 5);
  assert.equal(r.eligibleRate, 0.15);
}
{
  // Prazo de 10 anos, quota 50% -> 10%; contrato de antes de 07/10/2023 paga 28% sem redução.
  const r = reducedRateEligibility(comPrazo("c2", "2016-01-01", "2026-01-01"), "T2", 50, "2026-01-01");
  assert.equal(r.eligibleRate, 0.10);
  // (28% - 10%) x 500 x 12 x 50% = 18% x 3000 = 540
  assert.equal(r.annualSavings, 540, "poupança à mão: 18% de 3000");
}
{
  // Prazo de 20 anos -> 5%.
  const r = reducedRateEligibility(comPrazo("c3", "2006-01-01", "2026-01-01"), "T2", 100, "2026-01-01");
  assert.equal(r.eligibleRate, 0.05);
}
{
  // Prazo de 4 anos -> não elegível.
  const r = reducedRateEligibility(comPrazo("c4", "2022-01-01", "2026-01-01"), "T2", 100, "2026-01-01");
  assert.equal(r.eligibleRate, null);
  assert.equal(r.annualSavings, null);
}
{
  // O bug de 13/10/2026: 11 anos de casa num contrato sem prazo registado NÃO é um contrato de
  // 10 anos. Não há taxa reduzida; fica a confirmar.
  const c: ContratoArt72 = { id: "c8", property_id: "p1", start_date: "2015-01-01", rent: 500, term_kind: "desconhecido", expected_end_date: null };
  const r = reducedRateEligibility(c, "T2", 100, "2026-01-01");
  assert.equal(r.eligibleRate, null, "sem prazo não se assume a duração");
  assert.equal(r.annualSavings, null);
  assert.equal(r.prazoDesconhecido, true, "mas assinala que vale a pena confirmar");
  const novo = reducedRateEligibility({ ...c, start_date: "2024-01-01" }, "T2", 100, "2026-01-01");
  assert.equal(novo.prazoDesconhecido, false, "com menos de 5 anos de casa não há nada a confirmar");
}
{
  // Contrato habitacional de 2024 com prazo de 5 anos: a base é 25% (Lei 56/2023), não 28%.
  const r = reducedRateEligibility(comPrazo("c9", "2024-01-01", "2029-01-01"), "T2", 100, "2026-01-01");
  assert.equal(r.eligibleRate, 0.15);
  assert.equal(r.annualSavings, 600, "(25% - 15%) x 6000");
}
// Taxa autónoma por contrato: 25% só na habitação celebrada desde 07/10/2023.
assert.equal(taxaAutonoma({ start_date: "2023-10-07" }, "T1"), 0.25);
assert.equal(taxaAutonoma({ start_date: "2023-10-06" }, "T1"), 0.28, "antes da lei, sem renovação conhecida");
assert.equal(taxaAutonoma({ start_date: "2025-01-01" }, "Loja"), 0.28, "não habitacional fica a 28%");
assert.equal(taxaAutonoma({ start_date: "2025-01-01" }, null), 0.28, "uso por confirmar: o lado prudente");
{
  // Comércio nunca beneficia, mesmo com contrato antigo.
  const c: Pick<Contract, "id" | "property_id" | "start_date" | "rent"> = {
    id: "c5", property_id: "p1", start_date: "2000-01-01", rent: 25,
  };
  const r = reducedRateEligibility(c, "Garagem", 100, "2026-01-01");
  assert.equal(r.uso, "comercial");
  assert.equal(r.eligibleRate, null);
}
{
  // Sem tipologia preenchida -> "a confirmar", nunca se assume habitação.
  const c: Pick<Contract, "id" | "property_id" | "start_date" | "rent"> = {
    id: "c6", property_id: "p1", start_date: "2000-01-01", rent: 300,
  };
  const r = reducedRateEligibility(c, null, 100, "2026-01-01");
  assert.equal(r.uso, "a_confirmar");
  assert.equal(r.eligibleRate, null);
}
{
  // Habitação sem data de início -> sem duração, sem elegibilidade (não se inventa).
  const c: Pick<Contract, "id" | "property_id" | "start_date" | "rent"> = {
    id: "c7", property_id: "p1", start_date: null, rent: 300,
  };
  const r = reducedRateEligibility(c, "T1", 100, "2026-01-01");
  assert.equal(r.uso, "habitacao");
  assert.equal(r.durationYears, null);
  assert.equal(r.eligibleRate, null);
}

// ---------- aimiExposure (P3-5) ----------
type PropAimi = Pick<Property, "id" | "vpt" | "status" | "typology" | "matriz_article">;
function prop(id: string, vpt: number, extra: Partial<PropAimi> = {}): [string, PropAimi] {
  return [
    id,
    { id, vpt, status: "arrendado", typology: "T2", matriz_article: `182341-U-${id}`, ...extra },
  ];
}
{
  const propertiesById = new Map<string, PropAimi>([
    prop("p1", 500_000),
    prop("p2", 300_000, { status: "terreno" }), // excluído (rústico)
    prop("p3", 200_000, { status: "vendido" }), // nem entra: já não é da família
    prop("p5", 200_000),
  ]);
  const owners: PropertyOwner[] = ["p1", "p2", "p3", "p5"].map((property_id) => ({
    property_id,
    landlord_id: "L1",
    quota: 100,
  }));
  const r = aimiExposure("L1", owners, propertiesById);
  assert.equal(r.totalVpt, 700_000, "500k + 200k -- terreno e vendido ficam fora");
  assert.equal(r.overSingle, true);
  assert.equal(r.overCouple, false);
  assert.equal(r.excludedCount, 1, "o vendido nao e exclusao legal, o terreno e");
}
{
  // Quota aplicada corretamente e limite de casal ultrapassado.
  const propertiesById = new Map<string, PropAimi>([prop("p1", 700_000), prop("p6", 1_000_000)]);
  const owners: PropertyOwner[] = [
    { property_id: "p1", landlord_id: "L1", quota: 100 },
    { property_id: "p6", landlord_id: "L1", quota: 60 },
  ];
  const r = aimiExposure("L1", owners, propertiesById);
  assert.equal(r.totalVpt, 1_300_000, "700k + 60% de 1.000.000");
  assert.equal(r.overCouple, true);
}
{
  // As duas exclusões do art. 135.º-B que faltavam, e que valiam >1.500 EUR/ano ao avô:
  // rústico reconhecido pelo ARTIGO (status "vago", como o Portal os importa) e urbano
  // afeto a serviços. Sem tipologia na ficha, a fração continua a contar.
  const propertiesById = new Map<string, PropAimi>([
    prop("p1", 700_000),
    prop("r1", 50_000, { status: "vago", matriz_article: "182301-R-401" }),
    prop("s1", 310_000, { typology: "Serviços" }),
    prop("c1", 67_000, { typology: "Comércio" }),
    prop("x1", 40_000, { typology: null }),
  ]);
  const owners: PropertyOwner[] = ["p1", "r1", "s1", "c1", "x1"].map((property_id) => ({
    property_id,
    landlord_id: "L1",
    quota: 100,
  }));
  const r = aimiExposure("L1", owners, propertiesById);
  assert.equal(r.totalVpt, 740_000, "700k + os 40k sem tipologia; rustico e comercio fora");
  assert.equal(r.excludedCount, 3);
  assert.equal(r.excludedVpt, 427_000);
}
{
  // Taxas marginais do art. 135.º-F, medidas no VPT e não no que sobra da dedução.
  assert.equal(aimiTax(600_000), 0, "no limite ainda nao ha imposto");
  assert.equal(aimiTax(756_899.63), 1_098.3, "o caso real do avo: 0,7% sobre 156.899,63");
  assert.equal(aimiTax(1_000_000), 2_800, "400.000 x 0,7%");
  assert.equal(aimiTax(2_000_000), 12_800, "2.800 + 1.000.000 x 1%");
  assert.equal(aimiTax(2_500_000), 20_300, "12.800 + 500.000 x 1,5%");
}

// ---------- parseMatriz ----------
{
  const m = parseMatriz("182341-U-2381-K");
  assert.deepEqual(m, { freguesia: "182341", tipo: "U", artigo: "2381", fracaoSeccao: "K" });
}
{
  const m = parseMatriz("182301-R-401");
  assert.deepEqual(m, { freguesia: "182301", tipo: "R", artigo: "401", fracaoSeccao: null });
}
{
  const m = parseMatriz(null);
  assert.deepEqual(m, { freguesia: null, tipo: null, artigo: null, fracaoSeccao: null });
}

// ---------- anexoFRows: integração (reaproveita os números dos casos acima) ----------
{
  const owners: PropertyOwner[] = [{ property_id: "p1", landlord_id: "L1", quota: 50 }];
  const contracts = [
    { id: "c1", property_id: "p1", pf_contract_no: "123", start_date: "2016-01-01", rent: 500, term_kind: "prazo_certo" as const, expected_end_date: "2026-01-01" },
    // p2 não pertence a L1 (sem property_owners) -- não deve aparecer nas linhas.
    { id: "c2", property_id: "p2", pf_contract_no: "456", start_date: "2020-01-01", rent: 300 },
  ];
  const propertiesById = new Map<string, Pick<Property, "id" | "matriz_article" | "typology">>([
    ["p1", { id: "p1", matriz_article: "182341-U-2381-K", typology: "T2" }],
    ["p2", { id: "p2", matriz_article: "182341-U-9999-Z", typology: "T1" }],
  ]);
  const receipts = [{ property_id: "p1", amount: 3_000, withholding: 500, issue_date: "2025-01-05" }];
  const expenses = [
    { property_id: "p1", landlord_id: null, origem: "registada" as const, category: "imi" as const, amount: 1_200, expense_date: "2025-03-01" },
    { property_id: "p1", landlord_id: null, origem: "registada" as const, category: "condominio" as const, amount: 300, expense_date: "2025-04-01" },
  ];

  const rows = anexoFRows("L1", 2025, owners, contracts, propertiesById, receipts, expenses, "2026-01-01");
  assert.equal(rows.length, 1, "só o contrato da fração que L1 possui");
  const row = rows[0];
  assert.equal(row.contractId, "c1");
  assert.deepEqual(row.matriz, { freguesia: "182341", tipo: "U", artigo: "2381", fracaoSeccao: "K" });
  assert.equal(row.grossRent, 1_500, "3000 x 50% -- B1: sem somar a retenção");
  assert.equal(row.withholding, 250, "500 x 50%");
  assert.equal(row.imi, 600, "1200 x 50%");
  assert.equal(row.condominio, 150, "300 x 50%");
  assert.equal(row.reduced.eligibleRate, 0.10, "prazo de 10 anos");
  const semPrazo = anexoFRows("L1", 2025, owners, [{ ...contracts[0], term_kind: undefined, expected_end_date: null }], propertiesById, receipts, expenses, "2026-01-01");
  assert.equal(semPrazo[0].reduced.eligibleRate, null, "10 anos de casa sem prazo registado não dão 10% no Anexo F");
  assert.equal(row.reduced.annualSavings, 540);
}

// anexoFRows: uma fração com TRÊS contratos ao longo dos anos não pode sair três vezes com a
// mesma renda (2026-10-03: 46 linhas para os 21 contratos do António no quadro 4.1). Cada
// contrato leva as SUAS rendas; as despesas e os recibos sem contrato vão uma só vez para o
// contrato mais recente.
{
  const owners: PropertyOwner[] = [{ property_id: "p1", landlord_id: "L1", quota: 100 }];
  const contracts = [
    { id: "velho", property_id: "p1", pf_contract_no: "1", start_date: "2015-01-01", rent: 300 },
    { id: "saiu", property_id: "p1", pf_contract_no: "2", start_date: "2020-01-01", rent: 350 },
    { id: "novo", property_id: "p1", pf_contract_no: "3", start_date: "2025-07-01", rent: 400 },
  ];
  const propertiesById = new Map<string, Pick<Property, "id" | "matriz_article" | "typology">>([
    ["p1", { id: "p1", matriz_article: "182341-U-2381-K", typology: "T2" }],
  ]);
  const receipts = [
    { property_id: "p1", contract_id: "saiu", amount: 350 * 6, withholding: 0, issue_date: "2025-03-01" },
    { property_id: "p1", contract_id: "novo", amount: 400 * 6, withholding: 0, issue_date: "2025-10-01" },
    { property_id: "p1", contract_id: null, amount: 50, withholding: 0, issue_date: "2025-12-01" },
  ];
  const expenses = [
    { property_id: "p1", landlord_id: null, origem: "registada" as const, category: "imi" as const, amount: 200, expense_date: "2025-12-31" },
  ];
  const rows = anexoFRows("L1", 2025, owners, contracts, propertiesById, receipts, expenses, "2026-01-01");
  assert.deepEqual(rows.map((r) => r.contractId).sort(), ["novo", "saiu"], "o contrato sem rendas no ano não entra");
  assert.equal(rows.find((r) => r.contractId === "saiu")!.grossRent, 2100, "só as rendas dele");
  assert.equal(rows.find((r) => r.contractId === "novo")!.grossRent, 2450, "as dele + o recibo sem contrato");
  assert.equal(rows.reduce((a, r) => a + r.imi, 0), 200, "o IMI da fração entra uma só vez");
  assert.equal(
    rows.reduce((a, r) => a + r.grossRent, 0),
    computeLandlordFiscalYear("L1", 2025, owners, receipts, expenses).grossRent,
    "a soma do quadro bate com o mapa anual",
  );
}

// ---------- usoDoContrato: a finalidade do Portal ganha à tipologia ----------
{
  assert.equal(usoDoContrato({ purpose: "H_PERM" }, "Loja"), "habitacao");
  assert.equal(usoDoContrato({ purpose: " h_perm " }, "Loja"), "habitacao");
  assert.equal(usoDoContrato({ purpose: "NH" }, "T2"), "comercial");
  assert.equal(usoDoContrato({ purpose: " nh" }, "T2"), "comercial");
  assert.equal(usoDoContrato({ purpose_label: "Não habitacional" }, "T2"), "comercial");
  assert.equal(usoDoContrato({ purpose_label: "Arrendamento para fins não habitacionais" }, "T2"), "comercial");
  assert.equal(usoDoContrato({ purpose_label: "HABITAÇÃO não permanente" }, "Loja"), "habitacao");
  assert.equal(usoDoContrato({ purpose: "XYZ", purpose_label: "XYZ" }, "Loja"), "comercial", "desconhecido: tipologia");
  assert.equal(usoDoContrato({ purpose: "XYZ" }, "T1"), "habitacao");
  assert.equal(usoDoContrato({ purpose: null, purpose_label: null }, null), "a_confirmar");
  assert.equal(usoDoContrato({}, "T2"), "habitacao");

  assert.equal(taxaAutonoma({ start_date: "2025-01-01", purpose: "H_PERM" }, "Loja"), 0.25);
  assert.equal(taxaAutonoma({ start_date: "2025-01-01", purpose: "NH" }, "T2"), 0.28);

  const prazo10 = comPrazo("f1", "2024-01-01", "2034-01-01");
  const loja = reducedRateEligibility({ ...prazo10, purpose: "H_PERM" }, "Loja", 100, "2026-01-01");
  assert.equal(loja.eligibleRate, 0.10);
  assert.equal(loja.annualSavings, 900, "(25% - 10%) x 6000");
  assert.equal(reducedRateEligibility({ ...prazo10, purpose: "NH" }, "T2", 100, "2026-01-01").eligibleRate, null);

  // Art. 72.º só para habitação PERMANENTE; a taxa de base da habitação mantém-se.
  const semPrazo = { id: "f2", property_id: "p1", start_date: "2015-01-01", rent: 500, expected_end_date: null };
  for (const fim of [
    { purpose_label: "Habitação não permanente" },
    { purpose: "H_PERM", purpose_label: "Habitação não  permanente" },
    { purpose: "H_NPERM" },
    { purpose: "H_NPERM", purpose_label: "H_NPERM" },
  ]) {
    const r = reducedRateEligibility({ ...prazo10, ...fim }, "T2", 100, "2026-01-01");
    assert.equal(r.uso, "habitacao");
    assert.equal(r.eligibleRate, null, JSON.stringify(fim));
    assert.equal(r.annualSavings, null);
    assert.equal(r.naoPermanente, true);
    assert.equal(reducedRateEligibility({ ...semPrazo, ...fim }, "T2", 100, "2026-01-01").prazoDesconhecido, false);
    assert.equal(taxaAutonoma({ start_date: "2024-01-01", ...fim }, "Loja"), 0.25);
  }
  const permanente = { ...prazo10, purpose: "H_OUTRO", purpose_label: "Habitação permanente" };
  assert.equal(reducedRateEligibility(permanente, "T2", 100, "2026-01-01").eligibleRate, 0.10);

  // Rendas moderadas (art. 45.º-C do EBF): só 2026, só habitação, só até 2.300 € por mês.
  const antiga = { start_date: "2015-01-01", rent: 500 };
  assert.equal(taxaAutonoma(antiga, "T2", 2026), 0.1);
  assert.equal(taxaAutonoma({ ...antiga, rent: 2_300 }, "T2", 2026), 0.1, "o limite inclui-se");
  assert.equal(taxaAutonoma({ ...antiga, rent: 2_300.01 }, "T2", 2026), 0.28);
  assert.deepEqual([2025, 2027, undefined].map((ano) => taxaAutonoma(antiga, "T2", ano)), [0.28, 0.28, 0.28]);
  assert.equal(taxaAutonoma(antiga, "Loja", 2026), 0.28);
  assert.equal(taxaAutonoma(antiga, null, 2026), 0.28, "uso por confirmar: o lado prudente");

  // Taxas por fração e Anexo F com finalidade.
  const contratos = [
    { id: "a", property_id: "loja", pf_contract_no: "1", start_date: "2024-01-01", rent: 500, purpose: "H_PERM",
      term_kind: "prazo_certo" as const, expected_end_date: "2029-01-01" },
    { id: "b", property_id: "casa", pf_contract_no: "2", start_date: "2024-01-01", rent: 500, purpose: "NH" },
  ];
  const props = new Map<string, Pick<Property, "id" | "matriz_article" | "typology">>([
    ["loja", { id: "loja", matriz_article: null, typology: "Loja" }],
    ["casa", { id: "casa", matriz_article: null, typology: "T2" }],
  ]);
  const taxas = taxasAutonomas(contratos, props);
  assert.deepEqual([taxas.get("loja"), taxas.get("casa")], [0.25, 0.28]);
  const owners: PropertyOwner[] = ["loja", "casa"].map((property_id) => ({ property_id, landlord_id: "L1", quota: 100 }));
  const recibos = contratos.map((c) => ({ property_id: c.property_id, contract_id: c.id, amount: 1_000, withholding: 0, issue_date: "2025-01-01" }));
  const linhas = anexoFRows("L1", 2025, owners, contratos, props, recibos, [], "2026-01-01");
  assert.deepEqual(linhas.map((l) => [l.taxaAutonoma, l.reduced.uso, l.reduced.eligibleRate]), [
    [0.25, "habitacao", 0.15], [0.28, "comercial", null],
  ]);

  // A mesma fração com dois usos no ano: cada renda paga a taxa do seu contrato, como no Anexo F.
  const usos = [
    { ...contratos[1], id: "nh", start_date: "2020-01-01" },
    { ...contratos[1], id: "hab", start_date: "2025-12-01", purpose: "H_PERM" },
  ];
  const mistos = [["nh", 11_000], ["hab", 1_000], [null, 100]].map(([contract_id, amount]) => ({
    property_id: "casa", contract_id: contract_id as string | null, amount: Number(amount), withholding: 0, issue_date: "2025-12-05" }));
  const imposto = computeLandlordFiscalYear("L1", 2025, owners, mistos, [], taxasAutonomas(usos, props)).autonomousTax;
  assert.equal(imposto, 3_355, "28% de 11.000, 25% de 1.000 e 25% do recibo sem contrato");
  const doAnexo = anexoFRows("L1", 2025, owners, usos, props, mistos, [], "2026-01-01");
  assert.equal(Math.round(doAnexo.reduce((s, l) => s + l.grossRent * l.taxaAutonoma, 0) * 100) / 100, imposto);
}

console.log("irs.check.ts: OK");
