import { addMonthsKey } from "../format";
import type { DividaDaCarta } from "../minutas-cobranca";
import { eData, exigir } from "../validar";
import { MESES_DA_INTERPELACAO, cartaSugerida } from "./carta-sugerida";
import type { ContratoEmAtraso } from "./inquilinos";

export type CartaDeCobranca = "lembrete" | "interpelacao" | "resolucao";
export interface SugestaoDeCarta {
  /** A carta a propor primeiro; null sem rendas em atraso. */
  proxima: "lembrete" | "interpelacao" | null;
  /** Todas as cartas de cobrança que se justificam com estes meses em atraso. */
  opcoes: CartaDeCobranca[];
  motivo: string;
}

/** Quais as cartas de cobrança que se justificam. A sugerida é a de `carta-sugerida.ts`
 *  (1 a 2 meses, lembrete; 3 ou mais, interpelação); a resolução só entra com 3 ou mais. */
export function sugestaoDeCarta(mesesEmAtraso: number): SugestaoDeCarta {
  if (!(mesesEmAtraso >= 1)) return { proxima: null, opcoes: [], motivo: "Sem rendas em atraso." };
  const proxima = cartaSugerida(mesesEmAtraso);
  if (mesesEmAtraso < MESES_DA_INTERPELACAO) {
    return { proxima, opcoes: [proxima],
      motivo: `${mesesEmAtraso === 1 ? "Uma renda" : "Duas rendas"} em atraso: lembrete.` };
  }
  return { proxima, opcoes: [proxima, "resolucao"],
    motivo: `${mesesEmAtraso} rendas em atraso: interpelação, ou aviso de resolução.` };
}

export function dividaDaCarta(atraso: ContratoEmAtraso | undefined): DividaDaCarta {
  if (!atraso || atraso.meses < 1) return { total: 0, meses: [] };
  const total = Math.round(atraso.divida * 100);
  const base = Math.floor(total / atraso.meses);
  // O devedor usa meses inteiros de renda de referência; conserva-se esse total até ao cêntimo.
  return { total: total / 100, meses: Array.from({ length: atraso.meses }, (_, i) => ({
    mes: addMonthsKey(atraso.desde, i),
    valor: (i === atraso.meses - 1 ? total - base * i : base) / 100,
  })) };
}

export function planoDoAcordo(
  query: { prestacoes?: string; primeira?: string }, hoje: string,
): { prestacoes: number; primeira: string } {
  const prestacoes = Number(query.prestacoes ?? 3);
  const primeira = query.primeira ?? hoje;
  exigir(Number.isInteger(prestacoes) && prestacoes >= 1 && prestacoes <= 24,
    "Indica entre 1 e 24 prestações.");
  exigir(eData(primeira), "Indica uma data válida para a primeira prestação.");
  return { prestacoes, primeira };
}
