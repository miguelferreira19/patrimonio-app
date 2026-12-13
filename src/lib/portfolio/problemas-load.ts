import { cache } from "react";
import type { getSession } from "../data";
import { paginateAll } from "../paginate";
import { linhas } from "../supabase/dados";
import type { DespesaAnual, EntradaDeProblemas } from "./problemas";
import type { Snapshot } from "./snapshot";

type Cliente = Awaited<ReturnType<typeof getSession>>["supabase"];

export const carregarEntradaDeProblemas = cache(async (
  supabase: Cliente, snap: Snapshot, hoje: string,
): Promise<EntradaDeProblemas> => {
  const ano = Number(hoje.slice(0, 4));
  // O problema anual compara o último ano fechado com o anterior.
  const despesas = await paginateAll<DespesaAnual>(async (de, ate) => linhas<DespesaAnual>(
      await supabase.from("expenses").select("*")
        .gte("expense_date", `${ano - 2}-01-01`).lt("expense_date", `${ano}-01-01`)
        .order("id").range(de, ate), "expenses",
  ));
  return { snap, despesas, hoje };
});
