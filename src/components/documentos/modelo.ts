// Documentos por casa: agrupar, ordenar e procurar. Puro, serve o servidor e o browser.
import { GERAL, escopoSeguro, tipoDoDocumento, tituloDoDocumento, type TipoDocumento } from "@/lib/documentos";
import { normalizar } from "@/lib/portfolio/pesquisa";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import type { Snapshot } from "@/lib/portfolio/snapshot";
import type { DocumentoArquivado } from "./lista";

export interface Casa { id: string; matriz: string; curto: string; completo: string }
export type Item = DocumentoArquivado & {
  titulo: string;
  tipo: TipoDocumento;
  /** Outro documento da mesma casa tem o mesmo título: mostra-se o nome do ficheiro. */
  repetido: boolean;
  /** Só nos documentos de um artigo que nenhuma casa tem. */
  artigo: string | null;
  texto: string;
};
export interface Grupo { chave: string; nome: string; href: string | null; docs: Item[] }

export function casasDoSnapshot(snap: Snapshot): Casa[] {
  return snap.ativos.flatMap(({ property: p }) => p.matriz_article?.trim()
    ? [{ id: p.id, matriz: p.matriz_article, curto: snap.nomesCurtos[p.id] ?? nomeDaFracao(p), completo: nomeDaFracao(p) }]
    : []);
}

const comparar = (a: string, b: string) => a.localeCompare(b, "pt", { numeric: true });
const ORDEM: Partial<Record<TipoDocumento, number>> = { caderneta: 0, contrato: 1 };
const peso = (nome: string) => ORDEM[tipoDoDocumento(nome)] ?? 2;

/** Cadernetas e contratos primeiro; depois por título e, no empate, o mais recente. */
export function ordenarDocs<T extends DocumentoArquivado>(docs: T[]): T[] {
  return [...docs].sort((a, b) => peso(a.nome) - peso(b.nome)
    || comparar(tituloDoDocumento(a.nome), tituloDoDocumento(b.nome))
    || (b.atualizado ?? "").localeCompare(a.atualizado ?? ""));
}

/** Caminhos cujo título se repete dentro do mesmo escopo. */
export function comTituloRepetido(docs: DocumentoArquivado[]): Set<string> {
  const chave = (d: DocumentoArquivado) => `${d.escopo} ${tituloDoDocumento(d.nome)}`;
  const n = new Map<string, number>();
  for (const d of docs) n.set(chave(d), (n.get(chave(d)) ?? 0) + 1);
  return new Set(docs.filter((d) => n.get(chave(d))! > 1).map((d) => d.path));
}

/** Uma entrada por casa com documentos, por ordem alfabética; Geral e órfãos no fim, só admin. */
export function agruparPorCasa(docs: DocumentoArquivado[], casas: Casa[], admin: boolean): Grupo[] {
  const repetidos = comTituloRepetido(docs);
  const porEscopo = new Map(casas.map((c) => [escopoSeguro(c.matriz), c]));
  const item = (d: DocumentoArquivado, onde: string, artigo: string | null = null): Item => {
    const titulo = tituloDoDocumento(d.nome);
    return { ...d, titulo, artigo, tipo: tipoDoDocumento(d.nome), repetido: repetidos.has(d.path),
      texto: normalizar(`${titulo} ${d.nome} ${onde}`) };
  };
  const grupo = (chave: string, nome: string, href: string | null, lista: DocumentoArquivado[],
    onde: string, orfaos = false): Grupo =>
    ({ chave, nome, href, docs: ordenarDocs(lista).map((d) => item(d, onde, orfaos ? d.escopo : null)) });
  const deCasas = [...porEscopo].sort(([, a], [, b]) => comparar(a.curto, b.curto)).map(([escopo, c]) =>
    grupo(c.id, c.curto, `/arquivo?fracao=${encodeURIComponent(c.id)}`,
      docs.filter((d) => d.escopo === escopo), `${c.curto} ${c.completo}`));
  const resto = admin ? [
    grupo(GERAL, "Geral", `/arquivo?fracao=${GERAL}`, docs.filter((d) => d.escopo === GERAL), "Geral"),
    grupo("sem-casa", "Sem casa na app", null,
      docs.filter((d) => d.escopo !== GERAL && !porEscopo.has(d.escopo)), "Sem casa na app", true),
  ] : [];
  return [...deCasas, ...resto].filter((g) => g.docs.length > 0);
}

export function procurar(grupos: Grupo[], q: string, tipo: TipoDocumento | "todos"): Grupo[] {
  const termos = normalizar(q).split(" ").filter(Boolean);
  return grupos.map((g) => ({ ...g, docs: g.docs.filter((d) =>
    (tipo === "todos" || d.tipo === tipo) && termos.every((t) => d.texto.includes(t))) }))
    .filter((g) => g.docs.length > 0);
}
