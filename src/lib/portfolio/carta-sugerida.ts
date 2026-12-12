/** A partir de quantos meses em atraso a carta sugerida passa de lembrete a interpelação. */
export const MESES_DA_INTERPELACAO = 3;

export type CartaSugerida = "lembrete" | "interpelacao";

export const ROTULO_DA_CARTA_SUGERIDA: Record<CartaSugerida, string> = {
  lembrete: "lembrete", interpelacao: "interpelação",
};

/** A carta sugerida depende só dos meses em atraso: 1 a 2, lembrete; 3 ou mais, interpelação. */
export function cartaSugerida(meses: number): CartaSugerida {
  return meses >= MESES_DA_INTERPELACAO ? "interpelacao" : "lembrete";
}
