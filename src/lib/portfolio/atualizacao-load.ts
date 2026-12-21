import { rentUpdateEligibility, type RentEligibility } from "../calc";
import { todayISO } from "../format";
import { coeficientesEmVigor, comSubidasDosRecibos } from "../rent";
import type { createClient } from "../supabase/server";
import { linhas } from "../supabase/dados";
import type { Contract, RentUpdate, UpdateCoefficient } from "../types";

/** A elegibilidade de UM contrato, para as cartas, com a mesma conta da carteira (load.ts).
 *  Os pagamentos de um só contrato cabem numa página do PostgREST. */
export async function atualizacaoDoContrato(
  supabase: Awaited<ReturnType<typeof createClient>>, contract: Contract,
): Promise<RentEligibility> {
  const [updatesQ, coefQ, pagosQ] = await Promise.all([
    supabase.from("rent_updates").select("*").eq("contract_id", contract.id),
    supabase.from("update_coefficients").select("*"),
    supabase.from("payments").select("contract_id, ref_month, amount").eq("contract_id", contract.id)
      .order("ref_month", { ascending: false }),
  ]);
  const pagos = linhas<{ contract_id: string; ref_month: string; amount: number }>(pagosQ, "payments");
  return rentUpdateEligibility(contract,
    comSubidasDosRecibos(linhas<RentUpdate>(updatesQ, "rent_updates"), pagos, [contract]),
    coeficientesEmVigor(linhas<UpdateCoefficient>(coefQ, "update_coefficients")), todayISO());
}
