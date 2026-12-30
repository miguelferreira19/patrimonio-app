// O ANO fiscal: uma leitura, um cálculo (PLANO.md §3, Fase 5).
//
// Vive fora do `snapshot.ts` de propósito. O snapshot é a carteira HOJE e não carrega
// recibos de anos passados — carregá-los punha ~5.800 linhas em cada página da app para
// servir uma superfície que se abre de março a junho. O Ano paga a sua própria leitura, e
// só ele.
//
// Tudo o que é fiscal continua a vir do `irs.ts`, que já estava testado (incluindo o bug
// B1, em que o Anexo F somava a retenção duas vezes). Aqui só se junta e se ordena.

import {
  aimiExposure,
  anexoFRows,
  computeLandlordFiscalYear,
  reducedRateEligibility,
  taxasAutonomas,
  type AimiExposure,
  type AnexoFRow,
  type IrsReceiptInput,
  type LandlordFiscalYear,
} from "../irs";
import { paginateAll } from "../paginate";
import { createClient } from "../supabase/server";
import { todayISO } from "../format";
import type {
  Contract,
  Expense,
  Landlord,
  Property,
  PropertyOwner,
} from "../types";
import { linhas } from "../supabase/dados";
import { rendasPorAtribuir } from "./poupanca";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type PropriedadeDoAno = Pick<
  Property,
  "id" | "name" | "address" | "matriz_article" | "typology" | "vpt" | "status"
>;

export interface ContratoElegivel {
  contract: Contract;
  propertyName: string;
  /** Taxa do art. 72.º a que o contrato tem direito, e quanto poupa por ano. */
  rate: number;
  savings: number;
  anos: number;
}

export interface AnoDoSenhorio {
  landlord: Pick<Landlord, "id" | "name">;
  fy: LandlordFiscalYear;
  anexoF: AnexoFRow[];
  aimi: AimiExposure;
  elegiveisArt72: ContratoElegivel[];
  /** Despesas dedutíveis do ano anterior. Só para comparar: nunca entram na conta do ano. */
  despesasAnoAnterior: number;
  /** Rendas de meses do ano cujos recibos não têm data de emissão: não entram na conta do ano. */
  rendasSemData: number;
}

export interface DadosDoAno {
  ano: number;
  anos: number[];
  senhorios: Array<Pick<Landlord, "id" | "name">>;
  propriedades: PropriedadeDoAno[];
  owners: PropertyOwner[];
  /** Ano pedido e anterior, para saber o que ainda falta chegar. */
  despesasDosDoisAnos: Expense[];
  porSenhorio: AnoDoSenhorio[];
  /** Rendas do ano fora das declarações: o total da família não as tem. */
  porAtribuir: ReturnType<typeof rendasPorAtribuir>;
}

/** Anos oferecidos no seletor. 5 chega: antes disso não há dados importados nesta carteira. */
export const JANELA_ANOS = 5;

export async function carregarAno(anoPedido: number): Promise<DadosDoAno> {
  const supabase: SupabaseClient = await createClient();
  const anoCorrente = new Date().getFullYear();
  const anos = Array.from({ length: JANELA_ANOS }, (_, i) => anoCorrente - i);
  const ano = anos.includes(anoPedido) ? anoPedido : anoCorrente;
  const inicio = `${ano}-01-01`;
  const fim = `${ano}-12-31`;

  const [landlordsQ, ownersQ, propsQ, contractsQ, receiptsQ, recibosSemData, despesasDosDoisAnos] = await Promise.all([
    supabase.from("landlords").select("id,name").order("name"),
    supabase.from("property_owners").select("*"),
    supabase.from("properties").select("id,name,address,matriz_article,typology,vpt,status"),
    supabase.from("contracts").select("*"),
    // Recibos do ano por DATA DE EMISSÃO: é o critério do Anexo F (regime de caixa), e é
    // o mesmo que o /irs usava — não mudar para ref_month sem mudar a declaração.
    // PAGINADO: o .limit() nao passa por cima do max-rows (~1000) do PostgREST, e um recibo
    // que escape faz o Anexo F declarar menos renda do que houve.
    paginateAll<IrsReceiptInput>(async (from, to) => {
      const { data, error } = await supabase
        .from("receipts")
        .select("property_id,contract_id,amount,withholding,issue_date")
        .gte("issue_date", inicio)
        .lte("issue_date", fim)
        .eq("cancelled", false)
        .order("id", { ascending: true })
        .range(from, to);
      if (error) throw error;
      return (data ?? []) as IrsReceiptInput[];
    }),
    // Sem data de emissão não se sabe em que ano se declaram: contam-se à parte, pelo mês da renda.
    paginateAll<IrsReceiptInput>(async (from, to) =>
      linhas<IrsReceiptInput>(
        await supabase
          .from("receipts")
          .select("property_id,contract_id,amount,withholding,issue_date:ref_month")
          .is("issue_date", null)
          .gte("ref_month", inicio)
          .lte("ref_month", fim)
          .eq("cancelled", false)
          .order("id", { ascending: true })
          .range(from, to),
        "receipts",
      ),
    ),
    // PAGINADO, como os recibos: uma despesa que escape aumenta o imposto estimado.
    paginateAll<Expense>(async (from, to) =>
      linhas<Expense>(
        await supabase
          .from("expenses")
          .select("*")
          .gte("expense_date", `${ano - 1}-01-01`)
          .lte("expense_date", fim)
          .order("expense_date", { ascending: false })
          .order("id", { ascending: true })
          .range(from, to),
        "expenses",
      ),
    ),
  ]);

  const senhorios = linhas<Pick<Landlord, "id" | "name">>(landlordsQ, "landlords");
  const owners = linhas<PropertyOwner>(ownersQ, "property_owners");
  const propriedades = linhas<PropriedadeDoAno>(propsQ, "properties");
  const contratos = linhas<Contract>(contractsQ, "contracts");
  const recibos = receiptsQ;
  const despesas = despesasDosDoisAnos.filter((d) => d.expense_date >= inicio);
  const porId = new Map(propriedades.map((p) => [p.id, p]));
  const hoje = todayISO();
  const taxas = taxasAutonomas(contratos, porId, ano);

  const porSenhorio = senhorios.map((landlord) => {
    const quotas = new Map<string, number>();
    for (const o of owners) {
      if (o.landlord_id === landlord.id) quotas.set(o.property_id, o.quota ?? 100);
    }

    // Contratos ATIVOS elegíveis à taxa reduzida — olham para o presente, não para o ano
    // fiscal: é uma comunicação a fazer à AT hoje, mesmo que o contrato não tenha rendas
    // neste ano.
    const elegiveis: ContratoElegivel[] = contratos
      .filter((c) => c.status === "ativo" && quotas.has(c.property_id))
      .map((c) => {
        const r = reducedRateEligibility(
          c,
          porId.get(c.property_id)?.typology ?? null,
          quotas.get(c.property_id) ?? 100,
          hoje,
        );
        return {
          contract: c,
          propertyName: porId.get(c.property_id)?.name ?? "fração",
          rate: r.eligibleRate ?? 0,
          savings: r.annualSavings ?? 0,
          anos: r.durationYears ?? 0,
        };
      })
      .filter((e) => e.rate > 0 && e.savings > 0)
      .sort((a, b) => b.savings - a.savings);
    return {
      landlord,
      fy: computeLandlordFiscalYear(landlord.id, ano, owners, recibos, despesas, taxas),
      anexoF: anexoFRows(landlord.id, ano, owners, contratos, porId, recibos, despesas, hoje),
      aimi: aimiExposure(landlord.id, owners, porId),
      elegiveisArt72: elegiveis,
      rendasSemData: computeLandlordFiscalYear(landlord.id, ano, owners, recibosSemData, []).grossRent,
      despesasAnoAnterior:
        computeLandlordFiscalYear(landlord.id, ano - 1, owners, [], despesasDosDoisAnos).deductibleExpenses,
    };
  });

  return { ano, anos, senhorios, propriedades, owners, despesasDosDoisAnos, porSenhorio,
    porAtribuir: rendasPorAtribuir([...recibos, ...recibosSemData], owners) };
}
