// O que o ecrã da Saúde mostra. Puro: as ocorrências e os nomes curtos entram por argumento.
import { KIND_LABEL, SEVERITY_LABEL, countBySeverity, groupByKind, type HealthIssue } from "@/lib/health";
import { porResolver } from "./dados";

export const FILTROS = [
  { id: "resolver", rotulo: "Por resolver", href: "/saude" },
  { id: "erro", rotulo: "Erros", href: "/saude?gravidade=erro" },
  { id: "aviso", rotulo: "Avisos", href: "/saude?gravidade=aviso" },
  { id: "info", rotulo: "A completar", href: "/saude?gravidade=info" },
] as const;

const PESO = { erro: 0, aviso: 1, info: 2 };

function grupo([kind, lista]: [string, HealthIssue[]], nomes: Record<string, string>) {
  const linhas = lista.map((i, n) => ({
    chave: `${kind}-${n}`,
    nome: nomes[i.href?.match(/^\/fracoes\/(.+)$/)?.[1] ?? ""] ?? i.title,
    href: i.href,
    detalhe: i.detail,
  }));
  const casas = new Set(lista.map((i) => i.href));
  const saoCasas = casas.size === lista.length && lista.every((i) => i.href?.startsWith("/fracoes/"));
  const registos = lista.reduce((n, i) => n + (i.affectedCount ?? 1), 0);
  return {
    kind,
    titulo: KIND_LABEL[kind] ?? kind,
    peso: PESO[lista[0].severity],
    gravidade: SEVERITY_LABEL[lista[0].severity],
    total: saoCasas ? `${registos} ${registos === 1 ? "casa" : "casas"}` : `${registos} ${registos === 1 ? "registo" : "registos"}`,
    comum: linhas.length > 1 && linhas.every((l) => l.detalhe === linhas[0].detalhe) ? linhas[0].detalhe : null,
    linhas,
  };
}

export type GrupoDaSaude = ReturnType<typeof grupo>;

/** `gravidade` vem do URL: um valor que não se conhece mostra o que está por resolver. */
export function listaDaSaude(ocorrencias: HealthIssue[], gravidade: string | undefined, nomes: Record<string, string>) {
  const ativo = FILTROS.find((f) => f.id === gravidade)?.id ?? "resolver";
  const porGravidade = countBySeverity(ocorrencias);
  const n = porResolver(ocorrencias);
  const visiveis = ocorrencias.filter((o) => (ativo === "resolver" ? o.severity !== "info" : o.severity === ativo));
  return {
    ativo,
    porResolver: n,
    contagens: { resolver: n, ...porGravidade },
    // Os erros primeiro: a gravidade diz-se pela palavra e pela ordem, não pela cor.
    grupos: groupByKind(visiveis).map((g) => grupo(g, nomes)).sort((a, b) => a.peso - b.peso),
  };
}
