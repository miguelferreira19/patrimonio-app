import type { EstadoRenda, LinhaDeRenda } from "@/lib/portfolio/rendas";

export const SECCOES_DE_RENDAS = [
  { id: "em-atraso", titulo: "Em atraso", estados: ["em_atraso"] },
  { id: "em-dia", titulo: "Em dia", estados: ["paga", "por_receber"] },
  { id: "sem-informacao", titulo: "Sem informação", estados: ["sem_informacao"] },
] as const satisfies ReadonlyArray<{ id: string; titulo: string; estados: readonly EstadoRenda[] }>;

/** As três secções de Rendas, quem deve mais primeiro e o resto por ordem alfabética; as vazias ficam de fora. */
export function seccoesDeRendas(linhas: LinhaDeRenda[]) {
  return SECCOES_DE_RENDAS.map((s) => ({
    id: s.id, titulo: s.titulo,
    linhas: linhas.filter((l) => (s.estados as readonly EstadoRenda[]).includes(l.estado))
      .sort((a, b) => b.valorEmAtraso - a.valorEmAtraso || a.nome.localeCompare(b.nome, "pt")),
  })).filter((s) => s.linhas.length > 0);
}

export function correspondeAoNome(nome: string, pesquisa: string): boolean {
  const normalizar = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "")
    .trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-PT");
  return normalizar(nome).includes(normalizar(pesquisa));
}
