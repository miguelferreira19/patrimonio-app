"use server";

// Adiar e dispensar decisões da fila do Agora (PLANO.md §4, S3).
//
// A fila é recalculada a cada request a partir do snapshot, logo "já tratei disto" tem
// de viver na BD ou não sobrevive a um F5. O gerador continua a correr — isto só decide
// se o item se MOSTRA. Nada aqui apaga um facto.

import { revalidatePath } from "next/cache";
import { KIND_FEITO } from "@/lib/portfolio/feito";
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

const MAX_MARCAS = 200;

/** Marca ou desmarca prazos e cartas como feitos (portfolio/feito.ts). Aceita várias chaves
 *  porque as cartas de subida se geram todas de uma vez. */
export async function marcarFeitos(chaves: string[], feito: boolean): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const validas = Array.isArray(chaves) && chaves.length > 0 && chaves.length <= MAX_MARCAS
      && chaves.every((c) => typeof c === "string" && c.length > 0 && c.length <= 200);
    if (!validas) throw new Error("Não foi possível identificar o que marcar.");
    const agora = new Date().toISOString(), tabela = supabase.from("insight_state");
    const { error } = feito
      ? await tabela.upsert([...new Set(chaves)].map((subject) => ({ kind: KIND_FEITO, subject, snoozed_until: null,
        dismissed_at: agora, note: null, updated_at: agora })), { onConflict: "kind,subject" })
      : await tabela.delete().eq("kind", KIND_FEITO).in("subject", chaves);
    if (error) throw new Error(error.message);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Dá por vistos ou justificados vários sinais do Controlo de uma vez. Guarda o id de cada
 *  sinal, nunca o do grupo: um sinal novo do mesmo tipo volta a aparecer. */
export async function marcarSinais(ids: string[], nota: "Visto" | "Justificado"): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const validas = Array.isArray(ids) && ids.length > 0 && ids.length <= MAX_MARCAS
      && ids.every((c) => typeof c === "string" && c.length > 0 && c.length <= 200)
      && (nota === "Visto" || nota === "Justificado");
    if (!validas) throw new Error("Não foi possível identificar os sinais.");
    const agora = new Date().toISOString();
    const { error } = await supabase.from("insight_state").upsert([...new Set(ids)].map((subject) => ({ kind: "controlo",
      subject, snoozed_until: null, dismissed_at: agora, note: nota, updated_at: agora })), { onConflict: "kind,subject" });
    if (error) throw new Error(error.message);
    refresh();
    return { ok: true };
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
