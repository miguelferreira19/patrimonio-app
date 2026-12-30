# Finanças para decidir (30/12/2026)

Pedido: saber em Finanças se cada renda deve subir, até quanto, e quanto se ganha; e gerir o
património como uma empresa, com decisões apoiadas em números. Visual, um número por ecrã, o
resto em Detalhes. Medido e estimado sempre distinguidos. Nada lançado à mão.

## Regras (com fonte)

| Regra | Fonte | Onde |
|---|---|---|
| Coeficientes por aplicar recuperam-se até 3 anos | Código Civil, art. 1077.º, n.º 2, al. d) (texto lido) | `calc.ts`, `coeficientesAplicaveis` |
| Leitura prudente: 1.ª data possível = 1 de janeiro do ano (ou os 12 meses); nunca mais coeficientes do que anos completos | decisão nossa, não é lei | idem |
| Contrato novo: teto = última renda × 1,02 (mais coeficientes recuperáveis), só se a casa teve contrato celebrado entre 07/10/2018 e 06/10/2023, e só acima do limite geral por tipologia | Lei 56/2023, art. 34.º (texto lido) | `decidir.ts` |
| Limites gerais por tipologia (Viseu E2: 250/350/450/525/600/675; E1: 200/275/350/425/475/525) | Portaria 176/2019, anexo I. Revogada pela Portaria 454/2026/1: valor a confirmar | `decidir.ts` |
| 10% de IRS na habitação até 2.300 €/mês, rendas de 2026 | EBF, art. 45.º-C (DL 97/2026) | `irs.ts`, `taxaAutonoma(…, ano)` |
| Em 2027 volta a 25/28% (OE2027 aprovado; publicação por confirmar) | imprensa especializada | ganho depois de IRS como intervalo |

Nunca somar a subida legal e a diferença para o mercado. Custos por casa são atribuição
contabilística (`rentabilidade.ts`): indicadores com custos só no total da carteira.

## Contratos entre módulos

```ts
// src/lib/portfolio/decidir.ts (puro)
export type Veredito = "sobe" | "confirma" | "divida" | "espera";
export interface DecisaoDeRenda {
  contratoId: string; propertyId: string; nome: string; inquilino: string;
  /** /inquilinos/<chave> */ href: string;
  renda: number;
  /** Só com o coeficiente do ano em que vale; null em "espera" sem carta possível. */
  soEsteAno: number | null;
  /** Máximo legal hoje (= suggestedRent). */ nova: number | null;
  ganhoMes: number;                       // nova - renda, 0 quando não há subida
  coeficientes: CoeficienteAplicavel[];   // de calc.ts
  desde: string | null;                   // dia em que a renda nova pode valer
  parada: string | null;                  // última subida ou início do contrato
  veredito: Veredito;
  carta: SubidaPossivel | null;           // de baratas.ts; null em "espera"
  /** Uma casa vazia um mês custa N meses deste aumento (arredondado para cima). */
  mesesParaPagarUmVazio: number | null;
  /** Taxas de IRS entre as quais cai o ganho de 2027: [mínima, máxima]. */
  taxas: [number, number];
  novoContrato: NovoContrato | null;      // só habitação com comparação de mercado
}
export interface NovoContrato {
  mercado: number;                        // mediana INE × área (estimado)
  /** Teto legal da renda inicial, null quando a casa não teve contrato no período do art. 34.º */
  teto: number | null;
  /** min(mercado, teto): o que se pode pedir. Nunca abaixo da renda de hoje. */
  possivel: number;
  areaGrande: boolean;                    // > 150 m²: a mediana por m² exagera
  /** Meses que a casa pode estar vazia e ainda compensar no 1.º ano, face a manter com a subida legal. */
  mesesVaziosQueCompensam: number;
}
export interface ResumoDasDecisoes {
  linhas: DecisaoDeRenda[];               // por ganho, "espera" no fim por data
  porFazer: { n: number; mes: number };   // = cartasPorFazer(rendasBaratas(snap).cartas): tem de bater certo
  feitas: number;
  porVeredito: Record<Veredito, { n: number; mes: number }>;
  /** Parcelas do ganho mensal por fazer: soEsteAno + anosPorAplicar = porFazer.mes, ao cêntimo. */
  soEsteAno: number; anosPorAplicar: number;
  liquidoAno: [number, number];           // ganho anual depois de IRS, [pior, melhor]
  /** O que se perde se as cartas não seguirem antes de os coeficientes caducarem. */
  caduca: { data: string; mes: number; rendas: number } | null;
  /** Ganho acumulado em 5 anos: subir agora e todos os anos, contra deixar estar. */
  cincoAnos: Array<{ ano: number; subir: number; parado: number }>;
}
export function decisoesDeRenda(snap: Snapshot): ResumoDasDecisoes;

// src/lib/portfolio/anuncios.ts (puro): preparado para os preços pedidos de Viseu
export interface GrupoDeAnuncios {
  negocio: "arrendamento" | "venda"; concelho: string; zona: string | null; tipologia: string | null;
  medianaM2: number; amostra: number; recolhidoEm: string; fonte: string;
}
export const AMOSTRA_MINIMA = 10;
export function melhorGrupo(casa, negocio, grupos): { grupo: GrupoDeAnuncios; suficiente: boolean } | null;
export function precoPedido(casa, negocio, grupos): { valor: number; etiqueta: string; suficiente: boolean } | null;

// src/lib/portfolio/indicadores.ts (puro)
export type Certeza = "medido" | "estimado";
export interface Indicador { id: string; nome: string; valor: number | null; anterior: number | null;
  unidade: "eur" | "pct"; certeza: Certeza; melhor: "sobe" | "desce"; frase: string }
export interface Alavanca { id: string; nome: string; valor: number; unidade: "por_ano" | "uma_vez";
  certeza: Certeza; detalhe: string; href: string }
```

## Equipas

- A (cálculo): `lib/portfolio/decidir.ts`, `decidir.check.ts`, `anuncios.ts`, `anuncios.check.ts`.
- B (Subir rendas): `components/financas/baratas.tsx`, `subir.tsx`, `graficos/escada-renda.tsx`, `subir.check.cjs`, a função `verificarBaratas` de `reforma.check.cjs`.
- C (Indicadores): `lib/portfolio/indicadores.ts` e check, `components/financas/indicadores.tsx` e check, `resultado-load.ts`, `resultado.tsx`.
- Chefe: `lib/calc.ts`, `lib/irs.ts`, cartas, `financas/page.tsx`, resto dos checks, verificação.

## Resultado (30/12/2026)

- Lançado a 30/12/2026, com o OK da Margarida. tsc, 54 checks de cálculo, 27 de componentes e build verdes.
- Visto no browser: Subir rendas e Indicadores (375 px e computador, claro e escuro); carta, ficha e Impostos só a 375 px, claro.
- `recibosDesde` corta coeficientes de anos sem recibos; nunca prolonga os três anos.
- Falta: ligar os preços pedidos de Viseu (`anuncios.ts`); confirmar a publicação do OE2027 e os limites da Portaria 176/2019.
