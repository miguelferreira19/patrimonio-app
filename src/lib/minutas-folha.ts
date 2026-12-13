// A FOLHA: a carta inteira, na ordem em que sai no papel. Módulo PURO.
//
// A mesma estrutura alimenta o ecrã (`components/cartas/folha.tsx`) e o .docx
// (`api/minuta/...`), por isso as duas versões nunca divergem. O corpo vem de `Minuta`;
// aqui juntam-se remetente, destinatário, local e data, assunto, referência, saudação,
// fecho e assinatura, como numa carta de escritório português.

import { dataPorExtenso, LINHA } from "./minutas-cobranca";
import type { Minuta, MinutaDados, Senhorio } from "./minutas";
import { fmtIban } from "./validar";
import { nomeProprio } from "./format";
import { rotuloDaFracao, type FracaoBase } from "./portfolio/predios";

/** Morada para envelope: "Rua X, 23, 3500-005 Viseu" (o Portal dá "Rua X Nº: 23", a freguesia
 *  em maiúsculas e o concelho; a freguesia não faz falta ao correio). */
export function moradaPostal(p: FracaoBase["property"] & { postal_code?: string | null }): string {
  const rua = (p.address ?? "").replace(/\s+N\.?\s*[º°]\s*:?\s*/, ", ").replace(/\s+,/g, ",").trim();
  // Fração em propriedade horizontal (artigo com sufixo): o andar distingue os vizinhos.
  const andar = (p.matriz_article ?? "").split("-").length > 3 ? rotuloDaFracao(p) : null;
  const localidade = [p.postal_code, nomeProprio(p.municipality)].filter(Boolean).join(" ");
  return [rua, andar, localidade].filter(Boolean).join(", ");
}

export const MENCAO_REGISTADA = "Carta registada com aviso de receção";
const FECHO = "Com os melhores cumprimentos,";

export interface Assinante { legenda: string; nomes: string[] }

export interface Folha {
  /** Só nos acordos: o título em maiúsculas, no topo. */
  titulo: string | null;
  mencao: string | null;
  remetente: string[];
  destinatario: string[];
  localData: string;
  assunto: string | null;
  referencia: string | null;
  abertura: string | null;
  corpo: string[];
  fecho: string | null;
  assinaturas: Assinante[];
}

export function listaDeSenhorios(d: MinutaDados): Senhorio[] {
  return d.senhorios?.length ? d.senhorios : [{ nome: d.senhorio, nif: d.senhorioNif }];
}

/** Remetente a partir dos senhorios, por ordem de quota: moradas distintas (uma linha
 *  se iguais) e o IBAN do primeiro que o tenha. */
export function remetenteDosSenhorios(ls: Array<{ address?: string | null; iban?: string | null }>) {
  const moradas = [...new Set(ls.map((l) => l.address?.trim()).filter((m): m is string => Boolean(m)))];
  return { senhorioMorada: moradas.join("; ") || null, senhorioIban: ls.find((l) => l.iban)?.iban ?? null };
}

/** O que falta preencher à mão na carta (só para o ecrã). Vazio quando está completa. */
export function faltaNoRemetente(m: Minuta, d: MinutaDados): string | null {
  const falta = [
    m.formato === "carta" && !d.senhorioMorada && "a morada",
    m.paragrafos.some((p) => p.includes("IBAN")) && !d.senhorioIban && "o IBAN",
  ].filter(Boolean);
  return falta.length ? `Falta ${falta.join(" e ")} do senhorio` : null;
}

function referencia(d: MinutaDados): string {
  const contrato = d.contratoNo
    ? `Contrato de arrendamento n.º ${d.contratoNo} (Portal das Finanças)`
    : "Contrato de arrendamento";
  return `${contrato}, relativo à fração sita em ${d.morada}.`;
}

function assinante(legenda: string, d: MinutaDados): Assinante {
  const l = legenda.toLowerCase();
  const senhorios = listaDeSenhorios(d);
  if (l.includes("senhorio")) {
    return { legenda: senhorios.length > 1 ? legenda.replace("O Senhorio", "Os Senhorios") : legenda,
      nomes: senhorios.map((s) => s.nome) };
  }
  if (l.includes("cessionário")) return { legenda, nomes: [] };
  return { legenda, nomes: [d.inquilino] };
}

function blocoRemetente(d: MinutaDados): string[] {
  return [
    ...listaDeSenhorios(d).map((s) => `${s.nome}, NIF ${s.nif ?? LINHA}`),
    `Morada: ${d.senhorioMorada ?? LINHA}`,
  ];
}

function blocoDestinatario(d: MinutaDados): string[] {
  return [d.inquilino, d.morada, ...(d.inquilinoNif ? [`NIF ${d.inquilinoNif}`] : [])];
}

export function montarFolha(m: Minuta, d: MinutaDados): Folha {
  const carta = m.formato === "carta";
  return {
    titulo: carta ? null : m.assunto.toUpperCase(),
    mencao: carta && m.registada ? MENCAO_REGISTADA : null,
    remetente: carta ? blocoRemetente(d) : [],
    destinatario: carta ? blocoDestinatario(d) : [],
    localData: `${d.localidade ?? LINHA}, ${dataPorExtenso(d.hoje)}`,
    assunto: carta ? m.assunto : null,
    referencia: carta ? referencia(d) : null,
    abertura: carta ? `Exmo.(a) Senhor(a) ${d.inquilino},` : null,
    corpo: m.paragrafos,
    fecho: carta ? FECHO : null,
    assinaturas: m.assinaturas.map((l) => assinante(l, d)),
  };
}

/** Todo o texto da folha, numa só cadeia: para os checks e para copiar. */
export function textoDaFolha(f: Folha): string {
  return [f.titulo, f.mencao, ...f.remetente, ...f.destinatario, f.localData,
    f.assunto && `Assunto: ${f.assunto}`, f.referencia && `Referência: ${f.referencia}`,
    f.abertura, ...f.corpo, f.fecho, ...f.assinaturas.flatMap((a) => [a.legenda, ...a.nomes])]
    .filter((x): x is string => Boolean(x)).join("\n");
}
