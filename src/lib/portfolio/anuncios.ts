// PREÇOS PEDIDOS EM ANÚNCIOS (30/12/2026). Módulo PURO.
//
// Hão de chegar de uma recolha feita noutro lado: aqui não há leitura, schema nem pedidos.
// São preços PEDIDOS, não preços fechados, e a etiqueta di-lo sempre.

export interface GrupoDeAnuncios {
  negocio: "arrendamento" | "venda"; concelho: string; zona: string | null; tipologia: string | null;
  medianaM2: number; amostra: number; recolhidoEm: string; fonte: string;
}
export const AMOSTRA_MINIMA = 10;

export interface CasaAnunciada {
  municipality: string | null; parish: string | null; typology: string | null; area_m2: number | null;
}
type Negocio = GrupoDeAnuncios["negocio"];

/** Texto comparável: sem acentos, maiúsculas nem espaços a mais. */
export function semAcentos(texto: string | null | undefined): string {
  return (texto ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

const igual = (grupo: string, casa: string | null) => !!casa && semAcentos(grupo) === semAcentos(casa);

/** O mesmo negócio e concelho; a zona e a tipologia, quando o grupo as tem, têm de bater. */
function serve(g: GrupoDeAnuncios, casa: CasaAnunciada, negocio: Negocio): boolean {
  return g.negocio === negocio && g.medianaM2 > 0 && igual(g.concelho, casa.municipality)
    && (g.zona === null || igual(g.zona, casa.parish))
    && (g.tipologia === null || igual(g.tipologia, casa.typology));
}

/** 0 = zona e tipologia, 1 = zona, 2 = concelho e tipologia, 3 = concelho. */
const nivel = (g: GrupoDeAnuncios) => (g.zona === null ? 2 : 0) + (g.tipologia === null ? 1 : 0);

export function melhorGrupo(
  casa: CasaAnunciada, negocio: Negocio, grupos: GrupoDeAnuncios[],
): { grupo: GrupoDeAnuncios; suficiente: boolean } | null {
  // Do mais específico para o menos e, no mesmo nível, a recolha mais recente.
  const candidatos = grupos.filter((g) => serve(g, casa, negocio))
    .sort((a, b) => nivel(a) - nivel(b) || b.recolhidoEm.localeCompare(a.recolhidoEm));
  const chega = candidatos.find((g) => g.amostra >= AMOSTRA_MINIMA);
  if (chega) return { grupo: chega, suficiente: true };
  // A ordenação é estável: em empate de amostra ganha o mais específico.
  const maior = [...candidatos].sort((a, b) => b.amostra - a.amostra)[0];
  return maior ? { grupo: maior, suficiente: false } : null;
}

export function precoPedido(
  casa: CasaAnunciada, negocio: Negocio, grupos: GrupoDeAnuncios[],
): { valor: number; etiqueta: string; suficiente: boolean } | null {
  const area = casa.area_m2;
  const melhor = area && area > 0 ? melhorGrupo(casa, negocio, grupos) : null;
  if (!melhor) return null;
  const { grupo, suficiente } = melhor;
  const anuncios = `${grupo.amostra} ${grupo.amostra === 1 ? "anúncio" : "anúncios"}`;
  return {
    valor: Math.round(grupo.medianaM2 * area! * 100) / 100,
    etiqueta: `preço pedido, ${anuncios} em ${grupo.zona ?? grupo.concelho}${suficiente ? "" : ", amostra pequena"}`,
    suficiente,
  };
}
