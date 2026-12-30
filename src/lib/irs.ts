// Apoio ao IRS por senhorio (PLANO.md P2-2, P2-6, P2-7, P3-5). Módulo PURO: sem Supabase,
// sem React. A página `(app)/irs` e a rota `/api/irs` (export do Anexo F) importam daqui os
// MESMOS cálculos, para o ecrã e o Excel nunca divergirem.
//
// AVISO EM TODO O MÓDULO: são ESTIMATIVAS para apoio à decisão — não é aconselhamento fiscal
// vinculativo. Confirmar sempre no simulador da AT ou com contabilista (ver PLANO.md §9).

import type { Contract, Expense, ExpenseCategory, Property, PropertyOwner, Receipt } from "./types";

// ---------------------------------------------------------------------------
// Escalões de IRS (englobamento) — única tabela deste ficheiro que precisa de
// manutenção anual. Marcada claramente para ser fácil de atualizar.
// ---------------------------------------------------------------------------

export interface IrsBracket {
  /** Limite superior do escalão em EUR (exclusive); null = último escalão, sem limite. */
  upTo: number | null;
  /** Taxa marginal aplicada só à fatia de rendimento dentro deste escalão. */
  rate: number;
}

/**
 * Escalões gerais do art.º 68.º do CIRS (Continente, rendimento coletável), POR ANO FISCAL:
 * o IRS de 2025 calcula-se com os escalões de 2025, não com os do ano em que se declara.
 * ESTIMATIVA — não confirmada campo a campo contra a tabela oficial da AT. Ano novo = mais
 * uma entrada aqui; a UI mostra sempre o ano da tabela que usou.
 */
export const IRS_BRACKETS_BY_YEAR: Record<number, IrsBracket[]> = {
  2025: [
    { upTo: 8_059, rate: 0.125 },
    { upTo: 12_160, rate: 0.16 },
    { upTo: 17_233, rate: 0.215 },
    { upTo: 22_306, rate: 0.244 },
    { upTo: 28_400, rate: 0.314 },
    { upTo: 41_629, rate: 0.349 },
    { upTo: 44_987, rate: 0.431 },
    { upTo: 83_696, rate: 0.446 },
    { upTo: null, rate: 0.48 },
  ],
  // 2026 (Lei n.º 73-A/2025, OE2026): limites de 2025 atualizados em 3,51% e taxas
  // do 2.º ao 5.º escalão reduzidas em 0,3 p.p.
  2026: [
    { upTo: 8_342, rate: 0.125 },
    { upTo: 12_587, rate: 0.157 },
    { upTo: 17_838, rate: 0.212 },
    { upTo: 23_089, rate: 0.241 },
    { upTo: 29_397, rate: 0.311 },
    { upTo: 43_090, rate: 0.349 },
    { upTo: 46_566, rate: 0.431 },
    { upTo: 86_634, rate: 0.446 },
    { upTo: null, rate: 0.48 },
  ],
};

/**
 * Escalões aplicáveis a um ano fiscal: os do próprio ano, ou, se ainda não estiverem
 * na tabela, os do ano mais recente que lá esteja. Devolve também o ano usado, para a
 * UI poder dizer ao utilizador quando está a extrapolar (ex.: IRS de 2027 com escalões
 * de 2026, enquanto o Orçamento do Estado seguinte não sair).
 */
export function bracketsForYear(year: number): { brackets: IrsBracket[]; bracketsYear: number } {
  const years = Object.keys(IRS_BRACKETS_BY_YEAR).map(Number).sort((a, b) => a - b);
  const match = years.filter((y) => y <= year).pop() ?? years[0]!;
  return { brackets: IRS_BRACKETS_BY_YEAR[match]!, bracketsYear: match };
}

/** Taxa autónoma da Categoria F (art.º 72.º, n.º 1, al. e), do CIRS): a geral, e a do
 *  arrendamento NÃO habitacional. */
export const AUTONOMOUS_RATE = 0.28;
/** Arrendamento habitacional: 25% (art.º 72.º, n.º 2, na redação da Lei 56/2023), para
 *  contratos celebrados ou renovados a partir de 07/10/2023 (entendimento da AT). */
export const HABITACIONAL_RATE = 0.25;
export const INICIO_TAXA_HABITACIONAL = "2023-10-07";

/** Rendas de 2026: 10% na habitação com renda mensal até 2.300 € (art. 45.º-C do EBF, aditado
 *  pelo DL 97/2026). O Orçamento de 2027, aprovado, revoga-o para as rendas desde 01/01/2027:
 *  por isso só vale para 2026. Se a revogação não chegar a ser publicada, juntar aqui os anos. */
export const ANO_DA_RENDA_MODERADA = 2026;
export const RENDA_MODERADA_MAX = 2_300;
export const RENDA_MODERADA_RATE = 0.1;

/** A taxa autónoma de um contrato. Sem `ano`, a do regime geral (a que se espera de 2027 em diante).
 *  ponytail: um contrato antigo RENOVADO depois de 07/10/2023 também passa a 25%; sem as datas
 *  de renovação (42 contratos sem prazo registado) fica a 28%, o lado prudente: sobrestima o
 *  imposto autónomo, nunca o subestima. */
export function taxaAutonoma(
  c: Pick<Contract, "start_date" | "purpose" | "purpose_label"> & { rent?: number },
  typology: string | null,
  ano?: number,
): number {
  if (ano === ANO_DA_RENDA_MODERADA && c.rent !== undefined && c.rent > 0 && c.rent <= RENDA_MODERADA_MAX
    && usoDoContrato(c, typology) === "habitacao") return RENDA_MODERADA_RATE;
  const recente = (c.start_date ?? "") >= INICIO_TAXA_HABITACIONAL;
  return recente && usoDoContrato(c, typology) === "habitacao" ? HABITACIONAL_RATE : AUTONOMOUS_RATE;
}

/** A taxa autónoma por id de contrato e, para os recibos sem contrato, por id de fração (a do
 *  contrato mais recente dela). A mesma fração pode ter tido contratos de usos diferentes no ano. */
export function taxasAutonomas(
  contracts: Array<Pick<Contract, "id" | "property_id" | "start_date" | "purpose" | "purpose_label"> & { rent?: number }>,
  propertiesById: Map<string, Pick<Property, "typology">>,
  ano?: number,
): Map<string, number> {
  const recente = new Map<string, (typeof contracts)[number]>();
  for (const c of contracts) {
    const atual = recente.get(c.property_id);
    if (!atual || (c.start_date ?? "") > (atual.start_date ?? "")) recente.set(c.property_id, c);
  }
  const taxa = (c: (typeof contracts)[number]) => taxaAutonoma(c, propertiesById.get(c.property_id)?.typology ?? null, ano);
  return new Map([
    ...Array.from(recente, ([id, c]): [string, number] => [id, taxa(c)]),
    ...contracts.map((c): [string, number] => [c.id, taxa(c)]),
  ]);
}

const round2 = (v: number): number => Math.round(v * 100) / 100;

/**
 * Imposto por escalões marginais puros (soma de cada fatia à taxa do respetivo escalão).
 * Simplificação assumida (documentar sempre ao mostrar o resultado): SEM quociente conjugal
 * e SEM outras categorias de rendimento — trata o predial líquido deste senhorio como se
 * fosse a única base tributável. Na vida real ele soma-se a pensões/salários e pode cair em
 * escalões mais altos. Serve para comparar a ORDEM DE GRANDEZA com os 28% autónomos, não para
 * prever o imposto final da família.
 */
export function progressiveTax(taxableIncome: number, brackets: IrsBracket[]): number {
  if (taxableIncome <= 0) return 0;
  let tax = 0;
  let lower = 0;
  for (const b of brackets) {
    const upper = b.upTo ?? Infinity;
    if (taxableIncome <= lower) break;
    tax += (Math.min(taxableIncome, upper) - lower) * b.rate;
    lower = upper;
  }
  return round2(tax);
}

// ---------------------------------------------------------------------------
// P2-5/P2-6 — dedutibilidade de despesas no Anexo F (art.º 41.º do CIRS)
// ---------------------------------------------------------------------------

export type ExpenseDeductibility = "dedutivel" | "a_confirmar" | "excluida";

/**
 * Mapeamento despesas -> dedutibilidade no Anexo F, a partir das categorias existentes em
 * `expenses` (src/lib/types.ts — continua a não haver categoria própria para "imposto do
 * selo" nem "taxas autárquicas", que caem em `outras`). Decisão de mapeamento:
 *  - imi / condominio / conservacao: dedutíveis diretos, com coluna própria no Anexo F.
 *  - obras: AMBÍGUA — pode ser conservação/manutenção (dedutível) ou obra de valorização
 *    (excluída pelo art.º 41.º); a app não distingue as duas -> NÃO deduz, fica "a confirmar".
 *  - outras: categoria residual, dedutibilidade desconhecida -> "a confirmar".
 *  - seguro: prémio de seguro não é uma das rubricas dedutíveis do Anexo F -> excluída.
 *  - financiamento: juros/amortização de crédito -> excluída (regra explícita do art.º 41.º).
 */
export const EXPENSE_DEDUCTIBILITY: Record<ExpenseCategory, ExpenseDeductibility> = {
  imi: "dedutivel",
  condominio: "dedutivel",
  // Art.º 41.º: conservação e manutenção deduz. Só entra aqui quando a fonte já a
  // classificou como tal (o Anexo F tem coluna própria) — a `obras` genérica continua
  // "a confirmar", porque pode ser valorização.
  conservacao: "dedutivel",
  obras: "a_confirmar",
  outras: "a_confirmar",
  seguro: "excluida",
  financiamento: "excluida",
  // Art.º 41.º, n.º 1 CIRS: o imposto do selo deduz. Só chega ao fisco se for `registada`.
  selo: "dedutivel",
};

// ---------------------------------------------------------------------------
// Agregação por fração e ano — ano fiscal = ano de RECEBIMENTO (issue_date)
// ---------------------------------------------------------------------------

export type IrsReceiptInput = Pick<Receipt, "property_id" | "amount" | "withholding" | "issue_date"> &
  Partial<Pick<Receipt, "contract_id">>;
export type IrsExpenseInput = Pick<
  Expense,
  "property_id" | "landlord_id" | "category" | "amount" | "expense_date" | "origem"
>;

function yearOf(dateISO: string | null): number | null {
  if (!dateISO) return null;
  const y = parseInt(dateISO.slice(0, 4), 10);
  return Number.isNaN(y) ? null : y;
}

export interface PropertyReceiptTotals {
  /** Renda ILÍQUIDA (= `receipts.amount`), por inteiro (fração) — a quota do senhorio
   *  aplica-se depois. Ver a nota sobre a semântica de `amount` em receiptTotalsByProperty. */
  grossRent: number;
  withholding: number;
}

/**
 * Agrega os recibos por fração para UM ano fiscal, usando `issue_date` (data do recibo/
 * recebimento) — NÃO `ref_month` (o mês a que a renda diz respeito). Um recibo multi-mês
 * emitido em janeiro por rendas de meses do ano anterior conta TODO no ano de emissão; é a
 * armadilha do Anexo F assinalada no PLANO.md (P2-2/P2-6). Os recibos já vêm sem "Anulado"
 * (excluído no import, ver dados/gerar_sql_import.py).
 *
 * SEMÂNTICA DE `receipts.amount` (bug B1, corrigido 2026-07-24 — não voltar a trocar):
 * `amount` é o valor ILÍQUIDO (coluna "Valor" do ListaRecibos) e `withholding` é a
 * retenção; o líquido recebido é `amount − withholding`. É o que AMBOS os caminhos de
 * import escrevem: `dados/gerar_sql_import.py` (amount = fatia de `Valor`,
 * withholding = fatia de `Valor` − fatia de "Importância recebida") e o wizard
 * (`actions/import.ts`, mapeia "Valor" e deixa withholding a 0).
 * Esta função fazia `amount + withholding`, o que somava a retenção DUAS vezes e
 * inflacionava as rendas ilíquidas do Anexo F. Estava latente só porque a coluna
 * `withholding` ainda está a 0 em toda a BD; explodia no reimport pendente
 * (PLANO.md, Apêndice B.1). Quem é líquido é `payments.amount`, não este.
 */
export function receiptTotalsByProperty(
  receipts: IrsReceiptInput[],
  year: number,
): Map<string, PropertyReceiptTotals> {
  const out = new Map<string, PropertyReceiptTotals>();
  for (const r of receipts) {
    if (!r.property_id) continue;
    if (yearOf(r.issue_date) !== year) continue;
    const cur = out.get(r.property_id) ?? { grossRent: 0, withholding: 0 };
    cur.grossRent += r.amount;
    cur.withholding += r.withholding;
    out.set(r.property_id, cur);
  }
  return out;
}

export interface PropertyExpenseTotals {
  imi: number;
  condominio: number;
  /** obras + outras — NÃO entra no líquido predial; fica listado à parte para o utilizador confirmar. */
  toConfirm: number;
  /** imi + condominio — conveniência para quem só quer o total dedutível. */
  deductible: number;
}

/**
 * Agrega as despesas por fração para UM ano fiscal (`expense_date`), na perspetiva de UM
 * senhorio e já com a quota resolvida. Despesas sem `property_id` (gerais) não são
 * atribuíveis a uma fração do Anexo F — ficam fora.
 *
 * Três regras, e é o único sítio onde vivem (o mapa anual e o Anexo F passam os dois por
 * aqui, e não podem divergir):
 *
 * 1. `origem` tem de ser `registada`. DECISÃO DO UTILIZADOR (2026-07-26): uma despesa
 *    espelhada de um comproprietário serve a análise de carteira e a projeção, nunca o que
 *    se declara ao fisco — deduzir sem a fatura em nome do titular é outra coisa.
 * 2. `landlord_id` do próprio senhorio: a linha JÁ É a parte dele (foi o que declarou),
 *    entra por inteiro, sem multiplicar pela quota.
 * 3. `landlord_id` nulo: é uma conta da família, reparte-se pela quota. De outro senhorio:
 *    não é dedução deste, fica de fora.
 */
export function expenseTotalsByProperty(
  expenses: IrsExpenseInput[],
  year: number,
  landlordId: string,
  quotaPctByProperty: Map<string, number>,
): Map<string, PropertyExpenseTotals> {
  const out = new Map<string, PropertyExpenseTotals>();
  for (const e of expenses) {
    if (!e.property_id) continue;
    if (yearOf(e.expense_date) !== year) continue;
    // Uma despesa com senhorio só conta para ELE, mas continua a precisar da quota para o
    // caso da conta de família — por isso a titularidade é verificada dentro do share.
    if (e.landlord_id === null && !quotaPctByProperty.has(e.property_id)) continue;
    const valor = expenseShare(e, landlordId, quotaPctByProperty.get(e.property_id), {
      apenasRegistadas: true,
    });
    if (valor === 0) continue;

    const cur = out.get(e.property_id) ?? { imi: 0, condominio: 0, toConfirm: 0, deductible: 0 };
    const kind = EXPENSE_DEDUCTIBILITY[e.category];
    if (e.category === "imi") cur.imi += valor;
    else if (e.category === "condominio") cur.condominio += valor;
    if (kind === "dedutivel") cur.deductible += valor;
    else if (kind === "a_confirmar") cur.toConfirm += valor;
    out.set(e.property_id, cur);
  }
  return out;
}

/**
 * A parte de UM senhorio numa linha de despesa. Devolve 0 quando a linha não é dele.
 *
 * Vive aqui, e é usada tanto pelo Anexo F como pela página de Senhorios, porque a regra é
 * a mesma e escrevê-la duas vezes é como as duas superfícies passam a discordar:
 *  - `landlord_id` dele: a linha JÁ É a parte dele (foi o que declarou/pagou) — inteira;
 *  - `landlord_id` nulo: conta da família, reparte-se pela quota;
 *  - `landlord_id` de outro: não é dele.
 *
 * `apenasRegistadas` é a única diferença entre os dois consumidores, e é uma decisão do
 * utilizador (2026-07-26): ao FISCO só vai o que está registado, porque deduzir exige
 * fatura em nome do titular; à análise de carteira vai também o espelhado, que é a melhor
 * estimativa que existe para um senhorio sem dados próprios.
 */
export function expenseShare(
  e: IrsExpenseInput,
  landlordId: string,
  quotaPct: number | undefined,
  { apenasRegistadas }: { apenasRegistadas: boolean },
): number {
  if (apenasRegistadas && e.origem !== "registada") return 0;
  if (e.landlord_id === landlordId) return e.amount;
  if (e.landlord_id !== null) return 0;
  if (quotaPct === undefined) return 0; // não é titular desta fração
  return e.amount * (quotaPct / 100);
}

/** Quota (%) de um senhorio em cada fração de que é titular. */
export function quotaPctByProperty(owners: PropertyOwner[], landlordId: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const o of owners) {
    if (o.landlord_id === landlordId) m.set(o.property_id, o.quota ?? 100);
  }
  return m;
}

// ---------------------------------------------------------------------------
// P2-2/P2-6 — mapa anual por senhorio + simulação de regime
// ---------------------------------------------------------------------------

export interface LandlordFiscalYear {
  landlordId: string;
  year: number;
  grossRent: number;
  withholding: number;
  deductibleExpenses: number;
  toConfirmExpenses: number;
  /** max(0, grossRent - deductibleExpenses) — não modela perdas prediais por fração nem reporte
   *  de perdas entre anos; é uma simplificação assumida da estimativa. */
  netIncome: number;
  autonomousTax: number;
  englobedTax: number;
  /** Ano da tabela de escalões usada (pode ser anterior ao ano fiscal, ver bracketsForYear). */
  bracketsYear: number;
  bestRegime: "autonoma" | "englobamento";
  bestTax: number;
}

/** Mapa anual (P2-2/P2-6): rendas, retenções e despesas dedutíveis de um senhorio num ano
 *  fiscal, mais a simulação 28% autónoma vs englobamento. As quotas de `property_owners` são
 *  aplicadas AQUI — e só aqui — a rendas/despesas; o resto da app é sempre ótica de família. */
export function computeLandlordFiscalYear(
  landlordId: string,
  year: number,
  owners: PropertyOwner[],
  receipts: IrsReceiptInput[],
  expenses: IrsExpenseInput[],
  /** Taxa autónoma por contrato ou fração (`taxasAutonomas`). Sem ela, 28% para tudo. */
  taxas?: Map<string, number>,
): LandlordFiscalYear {
  const receiptTotals = receiptTotalsByProperty(receipts, year);
  const quotas = quotaPctByProperty(owners, landlordId);
  // As despesas já saem de expenseTotalsByProperty na medida deste senhorio (a quota é
  // aplicada lá, ou não é, consoante a linha seja a parte dele ou uma conta da família).
  const expenseTotals = expenseTotalsByProperty(expenses, year, landlordId, quotas);

  let grossRent = 0;
  let withholding = 0;
  let deductibleExpenses = 0;
  let toConfirmExpenses = 0;
  let rendaPelaTaxa = 0; // Σ renda × taxa do contrato, para a taxa média

  for (const o of owners) {
    if (o.landlord_id !== landlordId) continue;
    const quota = (o.quota ?? 100) / 100;
    const rt = receiptTotals.get(o.property_id);
    if (rt) {
      grossRent += rt.grossRent * quota;
      withholding += rt.withholding * quota;
    }
    const et = expenseTotals.get(o.property_id);
    if (et) {
      deductibleExpenses += et.deductible;
      toConfirmExpenses += et.toConfirm;
    }
  }

  for (const r of receipts) {
    const quota = r.property_id ? quotas.get(r.property_id) : undefined;
    if (!r.property_id || quota === undefined || yearOf(r.issue_date) !== year) continue;
    const taxa = taxas?.get(r.contract_id ?? "") ?? taxas?.get(r.property_id) ?? AUTONOMOUS_RATE;
    rendaPelaTaxa += r.amount * (quota / 100) * taxa;
  }

  grossRent = round2(grossRent);
  withholding = round2(withholding);
  deductibleExpenses = round2(deductibleExpenses);
  toConfirmExpenses = round2(toConfirmExpenses);
  const netIncome = Math.max(0, round2(grossRent - deductibleExpenses));

  // Cada contrato tem a sua taxa (`taxaAutonoma`): aqui é a média, pesada pela renda.
  const taxaMedia = grossRent > 0 ? rendaPelaTaxa / grossRent : AUTONOMOUS_RATE;
  const autonomousTax = round2(netIncome * taxaMedia);
  const { brackets, bracketsYear } = bracketsForYear(year);
  const englobedTax = progressiveTax(netIncome, brackets);
  const bestRegime: "autonoma" | "englobamento" = englobedTax <= autonomousTax ? "englobamento" : "autonoma";
  const bestTax = Math.min(autonomousTax, englobedTax);

  return {
    landlordId,
    year,
    grossRent,
    withholding,
    deductibleExpenses,
    toConfirmExpenses,
    netIncome,
    autonomousTax,
    englobedTax,
    bracketsYear,
    bestRegime,
    bestTax,
  };
}

// ---------------------------------------------------------------------------
// P2-7 — elegibilidade de taxa reduzida (art.º 72.º) por contrato
// ---------------------------------------------------------------------------

export type UsoClassification = "habitacao" | "comercial" | "a_confirmar";

const COMERCIAL_KEYWORDS = [
  "loja", "garagem", "armazem", "armazém", "escritorio", "escritório",
  "comercio", "comércio", "servicos", "serviços", "industria", "indústria",
];

/** Classifica o uso de uma fração a partir de `typology` (P0-2). Vazio -> "a_confirmar"
 *  (nunca se assume habitação sem informação — comércio/garagens não beneficiam do art.º 72.º). */
export function classifyUso(typology: string | null): UsoClassification {
  if (!typology || typology.trim() === "") return "a_confirmar";
  const t = typology.trim().toLowerCase();
  if (/^t\d/.test(t) || t.includes("habita")) return "habitacao";
  if (COMERCIAL_KEYWORDS.some((k) => t.includes(k))) return "comercial";
  return "a_confirmar";
}

/** A finalidade do contrato no Portal, normalizada: código em maiúsculas, etiqueta sem acentos. */
function finalidade(c: Pick<Contract, "purpose" | "purpose_label">): { codigo: string; etiqueta: string } {
  return {
    codigo: (c.purpose ?? "").trim().toUpperCase(),
    etiqueta: (c.purpose_label ?? "")
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/\s+/g, " "),
  };
}

/** Falta saber o prazo. "Sem termo" é um prazo conhecido: não falta nada. */
export function semPrazoRegistado(c: Pick<Contract, "term_kind" | "expected_end_date">): boolean {
  return c.term_kind !== "sem_termo" && !(c.term_kind === "prazo_certo" && c.expected_end_date);
}

/** O uso para o IRS: manda a finalidade do contrato; sem uma reconhecida, a tipologia. */
export function usoDoContrato(
  c: Pick<Contract, "purpose" | "purpose_label">,
  typology: string | null,
): UsoClassification {
  const { codigo, etiqueta } = finalidade(c);
  if (codigo === "NH") return "comercial";
  if (codigo.startsWith("H_")) return "habitacao";
  // "nao habitacional" contém "habitac": testa-se primeiro.
  if (etiqueta.includes("nao habitac")) return "comercial";
  if (etiqueta.includes("habitac")) return "habitacao";
  return classifyUso(typology);
}

/** Habitação que o Portal diz claramente não ser permanente: sem art.º 72.º. */
function naoPermanente(c: Pick<Contract, "purpose" | "purpose_label">): boolean {
  const { codigo, etiqueta } = finalidade(c);
  if (etiqueta.includes("nao permanente")) return true;
  return codigo.startsWith("H_") && codigo !== "H_PERM" && !etiqueta.includes("permanente");
}

/** Anos completos decorridos entre duas datas ISO (chão — não arredonda para cima). */
export function yearsBetween(startISO: string, endISO: string): number {
  const start = new Date(`${startISO}T00:00:00Z`);
  const end = new Date(`${endISO}T00:00:00Z`);
  let years = end.getUTCFullYear() - start.getUTCFullYear();
  const anniversary = new Date(start);
  anniversary.setUTCFullYear(start.getUTCFullYear() + years);
  if (anniversary.getTime() > end.getTime()) years -= 1;
  return Math.max(0, years);
}

/** Escalões do art.º 72.º do CIRS (contratos de habitação de longa duração), por ordem
 *  decrescente de anos — o primeiro que o contrato atinja é o aplicável. */
export const REDUCED_RATE_BRACKETS: Array<{ minYears: number; rate: number }> = [
  { minYears: 20, rate: 0.05 },
  { minYears: 10, rate: 0.10 },
  { minYears: 5, rate: 0.15 },
];
const MIN_ANOS_TAXA_REDUZIDA = 5;

export interface ReducedRateResult {
  contractId: string;
  propertyId: string;
  uso: UsoClassification;
  /** Duração CONTRATUAL (o prazo), não os anos que o inquilino já lá está. */
  durationYears: number | null;
  /** null = não elegível (< 5 anos), uso não habitacional, uso "a confirmar" ou prazo desconhecido. */
  eligibleRate: number | null;
  /** (taxa autónoma do contrato − taxa elegível) × renda anual bruta atual × quota do senhorio. */
  annualSavings: number | null;
  /** Habitação com 5+ anos de casa mas sem prazo registado: pode ser elegível, falta saber. */
  prazoDesconhecido: boolean;
  /** Habitação não permanente: fora do art.º 72.º, com ou sem prazo. */
  naoPermanente?: boolean;
}

/** P2-7: elegibilidade de um contrato à taxa reduzida de longa duração. Só contratos de
 *  HABITAÇÃO (uso "a_confirmar" ou "comercial" nunca entram) — é um ALERTA, não altera nada
 *  sozinho; a comunicação à AT segue a Portaria n.º 110/2019.
 *
 *  A duração é a do PRAZO do contrato (art.º 72.º, n.ºs 3 a 5: "contratos de duração igual ou
 *  superior a cinco anos"), não os anos decorridos desde o início. Até 13/10/2026 era esta
 *  última: um inquilino há 11 anos num contrato de um ano renovável aparecia a 10%, e o
 *  Anexo F sugeria declarar uma taxa a que o contrato não tem direito. Sem prazo registado
 *  não há taxa reduzida; o contrato fica `prazoDesconhecido` quando já leva 5+ anos. */
export function reducedRateEligibility(
  contract: Pick<
    Contract,
    "id" | "property_id" | "start_date" | "rent" | "term_kind" | "expected_end_date" | "purpose" | "purpose_label"
  >,
  typology: string | null,
  quotaPct: number,
  todayISO: string,
): ReducedRateResult {
  const uso = usoDoContrato(contract, typology);
  const base = {
    contractId: contract.id,
    propertyId: contract.property_id,
    uso,
    naoPermanente: uso === "habitacao" && naoPermanente(contract),
  };
  if (uso !== "habitacao" || base.naoPermanente || !contract.start_date) {
    return { ...base, durationYears: null, eligibleRate: null, annualSavings: null, prazoDesconhecido: false };
  }
  if (contract.term_kind !== "prazo_certo" || !contract.expected_end_date) {
    const longo = yearsBetween(contract.start_date, todayISO) >= MIN_ANOS_TAXA_REDUZIDA;
    return { ...base, durationYears: null, eligibleRate: null, annualSavings: null, prazoDesconhecido: longo };
  }
  const durationYears = yearsBetween(contract.start_date, contract.expected_end_date);
  const bracket = REDUCED_RATE_BRACKETS.find((b) => durationYears >= b.minYears);
  const eligibleRate = bracket?.rate ?? null;
  const annualSavings =
    eligibleRate !== null
      ? round2((taxaAutonoma(contract, typology) - eligibleRate) * contract.rent * 12 * (quotaPct / 100))
      : null;
  return { ...base, durationYears, eligibleRate, annualSavings, prazoDesconhecido: false };
}

// ---------------------------------------------------------------------------
// P3-5 — Monitor de AIMI
// ---------------------------------------------------------------------------

export const AIMI_THRESHOLD_SINGLE = 600_000;
export const AIMI_THRESHOLD_COUPLE = 1_200_000;

export interface AimiExposure {
  landlordId: string;
  totalVpt: number;
  overSingle: boolean;
  overCouple: boolean;
  /** Imposto do ano, em euros, pelas taxas marginais do art. 135.º-F (pessoa singular). */
  tax: number;
  /** Frações deixadas de fora POR LEI (rústicos, comércio/serviços). Sem isto o total é
   *  um número que ninguém consegue reconciliar com a lista de frações. */
  excludedCount: number;
  excludedVpt: number;
}

/** AIMI de uma pessoa singular: dedução de 600.000 €, e depois taxas MARGINAIS sobre o
 *  valor tributável — 0,7% até 1.000.000, 1% entre 1 e 2 milhões, 1,5% acima disso
 *  (art. 135.º-F do CIMI). Os escalões medem-se no VPT total, não no que sobra da dedução. */
export function aimiTax(totalVpt: number): number {
  if (totalVpt <= AIMI_THRESHOLD_SINGLE) return 0;
  const ate1M = Math.min(totalVpt, 1_000_000) - AIMI_THRESHOLD_SINGLE;
  const ate2M = Math.max(0, Math.min(totalVpt, 2_000_000) - 1_000_000);
  const acima = Math.max(0, totalVpt - 2_000_000);
  return round2(ate1M * 0.007 + ate2M * 0.01 + acima * 0.015);
}

/** Prédio rústico. O artigo matricial é o teste fiável — `status` diz "vago" na maior parte
 *  dos rústicos da carteira, e só `terreno` era cego a todos eles. */
export function isRustico(matriz: string | null | undefined): boolean {
  return !!matriz && matriz.includes("-R-");
}

/**
 * Soma o VPT por quota (`property_owners`) e devolve o imposto.
 *
 * O que NÃO entra, e porquê:
 *  - `vendido`: já não é da família (P0-2c). Não é exclusão legal, por isso não conta como
 *    excluída — simplesmente não é património dela.
 *  - RÚSTICOS (`-R-` no artigo, ou `status = 'terreno'`): o AIMI incide sobre prédios
 *    urbanos. Antes só se olhava ao `status`, e os cinco rústicos do avô estão como "vago"
 *    porque foi assim que o Portal os importou: entravam todos na base.
 *  - urbanos de COMÉRCIO, INDÚSTRIA ou SERVIÇOS (art. 135.º-B n.º 2), reconhecidos pela
 *    tipologia (`classifyUso`), não pela finalidade do contrato: o AIMI é sobre o imóvel.
 *    Foi o erro grande: uma só fração de serviços
 *    (182341-U-2198-A, VPT 310.492 €) inflacionava o AIMI do avô em mais de 1.500 €/ano.
 *    Sem tipologia na ficha (`a_confirmar`) a fração CONTA — não se abate imposto por
 *    causa de um campo vazio.
 *
 * Continua a não recomendar redistribuir propriedade: isso é planeamento sucessório.
 */
export function aimiExposure(
  landlordId: string,
  owners: PropertyOwner[],
  propertiesById: Map<string, Pick<Property, "id" | "vpt" | "status" | "typology" | "matriz_article">>,
): AimiExposure {
  let total = 0;
  let excludedCount = 0;
  let excludedVpt = 0;
  for (const o of owners) {
    if (o.landlord_id !== landlordId) continue;
    const p = propertiesById.get(o.property_id);
    if (!p || !p.vpt || p.status === "vendido") continue;
    const parte = p.vpt * ((o.quota ?? 100) / 100);
    if (
      p.status === "terreno" ||
      isRustico(p.matriz_article) ||
      classifyUso(p.typology) === "comercial"
    ) {
      excludedCount += 1;
      excludedVpt += parte;
      continue;
    }
    total += parte;
  }
  total = round2(total);
  return {
    landlordId,
    totalVpt: total,
    overSingle: total > AIMI_THRESHOLD_SINGLE,
    overCouple: total > AIMI_THRESHOLD_COUPLE,
    tax: aimiTax(total),
    excludedCount,
    excludedVpt: round2(excludedVpt),
  };
}

// ---------------------------------------------------------------------------
// Anexo F — linhas por contrato (partilhadas pela página e pelo export Excel)
// ---------------------------------------------------------------------------

export interface MatrizParts {
  freguesia: string | null;
  tipo: string | null;
  artigo: string | null;
  fracaoSeccao: string | null;
}

/** Extrai Freguesia/Tipo/Artigo/Fração-Secção de `matriz_article` ("182341-U-2381-K" ->
 *  freguesia 182341, tipo U, artigo 2381, fração K) — mesmo formato usado em
 *  dados/analise_senhorio.py. Formato inesperado -> tudo null (fica em branco no export, não
 *  se inventa identificação matricial). */
export function parseMatriz(matrizArticle: string | null): MatrizParts {
  if (!matrizArticle) return { freguesia: null, tipo: null, artigo: null, fracaoSeccao: null };
  const parts = matrizArticle.split("-");
  return {
    freguesia: parts[0] ?? null,
    tipo: parts[1] ?? null,
    artigo: parts[2] ?? null,
    fracaoSeccao: parts[3] ?? null,
  };
}

export interface AnexoFRow {
  contractId: string;
  propertyId: string;
  pfContractNo: string | null;
  matriz: MatrizParts;
  startDate: string | null;
  quotaPct: number;
  /** Renda ilíquida do ano (issue_date), já × quota do senhorio. */
  grossRent: number;
  withholding: number;
  condominio: number;
  imi: number;
  /** Taxa autónoma do contrato sem redução (28%; 25% na habitação desde 07/10/2023; 10% na habitação em 2026). */
  taxaAutonoma: number;
  reduced: ReducedRateResult;
}

/** Linhas do Anexo F (Quadro 4.1/4.2) para um senhorio/ano: uma por contrato com rendas ou
 *  despesas dedutíveis nesse ano. Reutilizada pela página `(app)/irs` e pela rota
 *  `/api/irs` (export .xlsx) — nunca calcular isto duas vezes com números diferentes. */
export function anexoFRows(
  landlordId: string,
  year: number,
  owners: PropertyOwner[],
  contracts: Array<
    Pick<
      Contract,
      | "id" | "property_id" | "pf_contract_no" | "start_date" | "rent" | "term_kind" | "expected_end_date"
      | "purpose" | "purpose_label"
    >
  >,
  propertiesById: Map<string, Pick<Property, "id" | "matriz_article" | "typology">>,
  receipts: IrsReceiptInput[],
  expenses: IrsExpenseInput[],
  todayISO: string,
): AnexoFRow[] {
  const quotaByProperty = quotaPctByProperty(owners, landlordId);
  const expenseTotals = expenseTotalsByProperty(expenses, year, landlordId, quotaByProperty);

  // As rendas são do CONTRATO, não da fração (2026-10-03). Somavam-se por fração e
  // colava-se o total a cada contrato dela — uma fração com três inquilinos ao longo dos
  // anos saía três vezes no quadro 4.1 com a mesma renda (46 linhas para 21 contratos do
  // António, e o mesmo no .xlsx que vai para a declaração). Os recibos sem contrato e as
  // despesas da fração entram UMA vez, na linha do contrato mais recente dela.
  const porContrato = new Map<string, PropertyReceiptTotals>();
  const semContrato = new Map<string, PropertyReceiptTotals>();
  for (const r of receipts) {
    if (!r.property_id || yearOf(r.issue_date) !== year) continue;
    const [mapa, chave] = r.contract_id ? [porContrato, r.contract_id] : [semContrato, r.property_id];
    const cur = mapa.get(chave) ?? { grossRent: 0, withholding: 0 };
    cur.grossRent += r.amount;
    cur.withholding += r.withholding;
    mapa.set(chave, cur);
  }
  const principal = new Map<string, Pick<Contract, "id" | "start_date">>();
  for (const c of contracts) {
    const p = principal.get(c.property_id);
    if (!p || (c.start_date ?? "") > (p.start_date ?? "")) principal.set(c.property_id, c);
  }

  const rows: AnexoFRow[] = [];
  for (const c of contracts) {
    const quotaPct = quotaByProperty.get(c.property_id);
    if (quotaPct === undefined) continue; // este senhorio não é titular desta fração
    const ePrincipal = principal.get(c.property_id)?.id === c.id;
    const proprio = porContrato.get(c.id);
    const orfao = ePrincipal ? semContrato.get(c.property_id) : undefined;
    const rt =
      proprio || orfao
        ? {
            grossRent: (proprio?.grossRent ?? 0) + (orfao?.grossRent ?? 0),
            withholding: (proprio?.withholding ?? 0) + (orfao?.withholding ?? 0),
          }
        : undefined;
    const et = ePrincipal ? expenseTotals.get(c.property_id) : undefined;
    if (!rt && !et) continue; // sem rendas nem despesas dedutíveis no ano — não entra no Anexo F
    const q = quotaPct / 100;
    const property = propertiesById.get(c.property_id);
    rows.push({
      contractId: c.id,
      propertyId: c.property_id,
      pfContractNo: c.pf_contract_no,
      matriz: parseMatriz(property?.matriz_article ?? null),
      startDate: c.start_date,
      quotaPct,
      grossRent: round2((rt?.grossRent ?? 0) * q),
      withholding: round2((rt?.withholding ?? 0) * q),
      // Sem `* q`: as despesas já vêm na medida deste senhorio (ver expenseTotalsByProperty).
      condominio: round2(et?.condominio ?? 0),
      imi: round2(et?.imi ?? 0),
      taxaAutonoma: taxaAutonoma(c, property?.typology ?? null, year),
      reduced: reducedRateEligibility(c, property?.typology ?? null, quotaPct, todayISO),
    });
  }
  return rows;
}
