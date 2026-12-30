// PREÇOS DE REFERÊNCIA DO CONCELHO DE VISEU (30/12/2026). Só constantes, cada uma com a fonte.
//
// ponytail: valores fixos, atualizados à mão a cada trimestre do INE; se isto pesar, passar a
// recolha para o cron do INE (exige `benchmarkForMetric` a filtrar por `source`).
// Os dois números dos anúncios saem de scripts/anuncios_viseu.py.

export const CONCELHO = "1823";

/** € por m² de área bruta privativa, a mesma da caderneta. */
export const VENDAS = {
  /** INE 0012234: mediana das casas já usadas vendidas (escrituras), apartamentos e moradias juntos. */
  usadas: 1512,
  /** INE 0012248: mediana da avaliação dos bancos para crédito, apartamentos. */
  apartamentos: 1840,
  /** O mesmo, moradias. */
  moradias: 1165,
};
export const PERIODO = { usadas: "12 meses até junho de 2026", bancos: "agosto de 2026", anuncios: "30 de dezembro de 2026" };

/** Quanto as casas variam entre si: 1.º e 3.º quartil sobre a mediana, em apartamentos usados à
 *  venda, construídos entre 1970 e 2014. Dos anúncios vem só esta variação, nunca o preço. */
export const VARIACAO = { baixo: 0.77, alto: 1.21, amostra: 87 };

/** € por m² PEDIDOS em lojas usadas (1.º e 3.º quartil). Não há preços de venda efetivos. */
export const LOJAS_PEDIDO = { baixo: 967, alto: 1919, amostra: 46 };

/** € por m² PEDIDOS em terrenos rústicos (1.º e 3.º quartil). O preço por m² cai com o tamanho. */
export const TERRENO_GRANDE_M2 = 5000;
export const TERRENOS_PEDIDO = {
  pequenos: { baixo: 5, alto: 25, amostra: 46 },
  grandes: { baixo: 2.5, alto: 11.6, amostra: 29 },
};
