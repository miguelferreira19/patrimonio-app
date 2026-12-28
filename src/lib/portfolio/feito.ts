// O ESTADO "FEITO" (n.º 4 e n.º 32 da lista de 28/12/2026). Módulo PURO.
//
// Um só estado para prazos e cartas, em `insight_state` com kind "prazo": marcar no
// Calendário tira do Início e das Tarefas, e gerar uma carta marca-a em todo o lado.
//
// As chaves têm de ser ESTÁVEIS. Nunca usar `effectiveFrom` (anda com o dia de hoje) nem o
// número de meses em atraso: a carta voltava a aparecer sozinha no mês seguinte.

import type { InsightState } from "../types";
import type { CartaSugerida } from "./carta-sugerida";

export const KIND_FEITO = "prazo";

/** Chave do que está feito -> dia em que se marcou ("YYYY-MM-DD"). */
export type Feitos = ReadonlyMap<string, string>;

export function feitosDaCarteira(estados: Pick<InsightState, "kind" | "subject" | "dismissed_at">[]): Feitos {
  return new Map(estados.flatMap((e) => e.kind === KIND_FEITO && e.dismissed_at
    ? [[e.subject, e.dismissed_at.slice(0, 10)] as const] : []));
}

/** Uma por subida: `elegivelDesde` só muda quando a renda volta a subir. */
export function chaveDaCartaDeRenda(contratoId: string, elegivelDesde: string): string {
  return `renda-${contratoId}-${elegivelDesde}`;
}

/** Uma por dívida, presa ao último mês PAGO: `desde` não serve, porque a dívida tem um teto de
 *  meses e a partir daí anda para a frente. O lembrete e a interpelação são cartas diferentes,
 *  por isso ao 3.º mês a tarefa volta a aparecer, com a carta seguinte. */
export function chaveDaCartaDeCobranca(
  tipo: CartaSugerida | "resolucao" | "acordo", c: { contract: { id: string }; ultimoPago: string | null },
): string {
  return `carta-${tipo}-${c.contract.id}-${c.ultimoPago ?? "inicio"}`;
}
