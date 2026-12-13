"use server";

// Adiar e dispensar decisões da fila do Agora (PLANO.md §4, S3).
//
// A fila é recalculada a cada request a partir do snapshot, logo "já tratei disto" tem
// de viver na BD ou não sobrevive a um F5. O gerador continua a correr — isto só decide
// se o item se MOSTRA. Nada aqui apaga um facto.

import { revalidatePath } from "next/cache";
import { fail, requireAdmin, type ActionResult } from "./util";


function refresh() {
  revalidatePath("/", "layout");
}

export async function dismissInsight(input: {
  kind: string;
  subject?: string;
  note?: string;
}): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const { error } = await supabase.from("insight_state").upsert(
      {
        kind: input.kind,
        subject: input.subject ?? "",
        snoozed_until: null,
        dismissed_at: new Date().toISOString(),
        note: input.note ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "kind,subject" },
    );
    if (error) throw new Error(error.message);
    refresh();
    return { ok: true, info: "Dispensado. Volta a aparecer se o reativares." };
  } catch (e) {
    return fail(e);
  }
}

/** Anula um adiar/dispensar. É o que torna as duas ações acima reversíveis, e é por isso
 *  que elas podem ser um clique só, sem confirmação. */
export async function restoreInsight(input: {
  kind: string;
  subject?: string;
}): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const { error } = await supabase
      .from("insight_state")
      .delete()
      .eq("kind", input.kind)
      .eq("subject", input.subject ?? "");
    if (error) throw new Error(error.message);
    refresh();
    return { ok: true, info: "Reposto na fila." };
  } catch (e) {
    return fail(e);
  }
}
