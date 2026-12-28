import type { EstadoRenda, LinhaDeRenda } from "@/lib/portfolio/rendas";

export const SECCOES_DE_RENDAS = [
  { id: "em-atraso", titulo: "Em atraso", estados: ["em_atraso"] },
  { id: "em-dia", titulo: "Em dia", estados: ["paga", "por_receber"] },
  { id: "sem-informacao", titulo: "Sem informação", estados: ["sem_informacao"] },
] as const satisfies ReadonlyArray<{ id: string; titulo: string; estados: readonly EstadoRenda[] }>;

/** As três secções de Rendas, quem deve mais primeiro e o resto por ordem alfabética; as vazias ficam de fora.
 *  `valor` é o número do grupo, o mesmo na legenda e no cabeçalho: dívida no atraso, renda por mês nas outras. */
export function seccoesDeRendas(linhas: LinhaDeRenda[]) {
  return SECCOES_DE_RENDAS.map((s) => {
    const suas = linhas.filter((l) => (s.estados as readonly EstadoRenda[]).includes(l.estado))
      .sort((a, b) => b.valorEmAtraso - a.valorEmAtraso || a.nome.localeCompare(b.nome, "pt"));
    const valor = suas.reduce((soma, l) => soma + (s.id === "em-atraso" ? l.valorEmAtraso : l.rendaMensal), 0);
    return { id: s.id, titulo: s.titulo, linhas: suas, valor };
  }).filter((s) => s.linhas.length > 0);
}
