// O ARQUIVO da carteira. Módulo PURO: só a convenção de nomes, sem I/O.
//
// Os ficheiros vivem num bucket privado do Supabase Storage (`documentos`, criado no fim
// do schema.sql) e NÃO há tabela a indexá-los. O caminho é o índice:
//
//     <escopo>__<nome do ficheiro>
//
// `escopo` é o ARTIGO MATRICIAL da fração a que o documento pertence, ou `geral` para o
// que é da carteira inteira (declarações de IRS, correspondência, minutas assinadas).
// Tudo fica na raiz do bucket: com pastas a sério, desenhar esta página eram ~50 idas ao
// Supabase (uma por fração); com nomes planos é um `list()` e um agrupamento em memória.
//
// Porquê o artigo matricial e não o `property.id`: é o que está escrito nas cadernetas
// prediais, nos contratos e no Portal das Finanças. Os PDFs das cadernetas já vêm com o
// artigo no nome (`182341-U-5077-A.pdf`), e é isso que deixa o `escopoSugerido` arquivar
// 30 ficheiros de uma vez sem ninguém escolher nada.

export const BUCKET = "documentos";
export const GERAL = "geral";

/** Separador entre escopo e nome. Dois underscores porque um só aparece em nomes de
 *  ficheiro a sério ("caderneta_predial.pdf") e partiria o caminho ao meio. */
const SEP = "__";

/** Nome de ficheiro que o Storage aceita sem surpresas: sem acentos, sem espaços, sem o
 *  separador. Não é cosmética — uma chave com caracteres fora do ASCII imprimível dá 400
 *  no upload e o utilizador via só "falhou". */
export function nomeSeguro(nome: string): string {
  const base = nome.split(/[\\/]/).pop() ?? nome; // nunca deixar passar caminho do disco
  return (
    base
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9._-]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^[._]+/, "")
      .slice(0, 120) || "documento"
  );
}

/** Escopo seguro: mesma higiene, mas o separador nunca pode sobreviver lá dentro. */
export function escopoSeguro(escopo: string | null | undefined): string {
  const cru = (escopo ?? "").trim();
  if (cru === "") return GERAL;
  return nomeSeguro(cru).replace(/_/g, "-");
}

export function caminho(escopo: string | null | undefined, nome: string): string {
  return `${escopoSeguro(escopo)}${SEP}${nomeSeguro(nome)}`;
}

/** O mesmo caminho com um sufixo antes da extensão: `x__contrato.pdf` → `x__contrato-2.pdf`.
 *  É o que o upload tenta quando o nome já existe, em vez de escrever por cima: um
 *  segundo "contrato.pdf" na mesma fração apagava o primeiro sem aviso (2026-10-03). */
export function comSufixo(path: string, n: number): string {
  const ponto = path.lastIndexOf(".");
  const temExtensao = ponto > path.indexOf(SEP) + SEP.length;
  return temExtensao ? `${path.slice(0, ponto)}-${n}${path.slice(ponto)}` : `${path}-${n}`;
}

/** Inverso de `caminho`. Um objeto sem separador (carregado à mão pelo Supabase Studio,
 *  por exemplo) cai em `geral` em vez de desaparecer da listagem. */
export function partirCaminho(path: string): { escopo: string; nome: string } {
  const i = path.indexOf(SEP);
  if (i < 0) return { escopo: GERAL, nome: path };
  return { escopo: path.slice(0, i), nome: path.slice(i + SEP.length) };
}

/** Forma comparável de um artigo matricial: só letras e dígitos, tudo o resto vira `-`.
 *  Existe porque `182341-U-4260-1ºPES` chega dos dois lados escrito de maneira diferente
 *  (o `º` do artigo, o `_` a que o nome de ficheiro o reduz) e sem isto nunca casava. */
function chaveComparavel(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * A que fração pertence um ficheiro, a julgar pelo nome. Devolve o artigo matricial
 * quando o reconhece; `null` quando não há palpite (o formulário decide).
 *
 * Entre vários artigos que apareçam no nome ganha o MAIS COMPRIDO: `182341-U-3500-A` e
 * `182341-U-3500` são ambos artigos reais, e o palpite certo é o específico.
 */
export function escopoSugerido(nome: string, matrizes: Array<string | null>): string | null {
  const alvo = chaveComparavel(nome);
  let melhor: string | null = null;
  let melhorLen = 0;
  for (const m of matrizes) {
    if (!m) continue;
    const chave = chaveComparavel(m);
    if (chave.length === 0 || !alvo.includes(chave)) continue;
    if (chave.length > melhorLen) {
      melhor = m;
      melhorLen = chave.length;
    }
  }
  return melhor;
}

export type TipoDocumento = "caderneta" | "contrato" | "irs" | "carta" | "outro";

export const TIPO_DOCUMENTO_LABEL: Record<TipoDocumento, string> = {
  caderneta: "Caderneta",
  contrato: "Contrato",
  irs: "IRS",
  carta: "Carta",
  outro: "Outro",
};

const semExtensao = (nome: string) => nome.replace(/\.[A-Za-z0-9]{1,5}$/, "");
/** Um nome que É um artigo: "182341-U-5077-A", a 2.ª cópia "…-A-2" e "…-1_PES" (o º vira _). */
const ARTIGO = /^\d{6}-[ur]-\d+(?:-[a-z0-9]+)?(?:[-_][a-z0-9]{1,3})?$/i;

/** O título de um documento para listas e pesquisa: "Caderneta", "Contrato 2019", "Contrato 2".
 *  O que não é caderneta nem contrato fica com o nome do ficheiro, limpo. */
export function tituloDoDocumento(nome: string): string {
  const tipo = tipoDoDocumento(nome), base = semExtensao(nome);
  const semArtigo = base.replace(/^\d{6}-[ur]-\d+(?:-[a-z0-9]{1,3}(?![a-z0-9]))?/i, "");
  if (tipo === "caderneta" || tipo === "contrato") {
    const ano = semArtigo.match(/(?<!\d)(?:19|20)\d{2}(?!\d)/)?.[0];
    // "-2" é a segunda cópia; o "-12" de "2025-12" e o "-01" de "2021-05-01" são datas.
    const copia = base.match(ARTIGO.test(base) ? /^\d{6}-[ur]-\d+-[a-z0-9]+-(\d{1,2})$/i : /-(\d|(?<!\d-)\d{2})$/)?.[1];
    return [TIPO_DOCUMENTO_LABEL[tipo], ano, copia].filter(Boolean).join(" ");
  }
  const limpo = semArtigo.replace(/[_\s]+/g, " ").replace(/^[\s-]+|[\s-]+$/g, "");
  return limpo ? limpo.charAt(0).toUpperCase() + limpo.slice(1) : TIPO_DOCUMENTO_LABEL[tipo];
}

/** O tipo de um documento, a julgar pelo nome (V4 F7, filtros do Arquivo). Sem tabela a
 *  indexar o bucket, o nome é a única pista; o que não se reconhece é "outro". Uma
 *  caderneta chama-se pelo próprio artigo (`182341-U-5077-A.pdf`), por isso um nome que É
 *  um artigo matricial conta como caderneta. */
export function tipoDoDocumento(nome: string): TipoDocumento {
  const n = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  if (/caderneta/.test(n) || ARTIGO.test(semExtensao(n))) return "caderneta";
  if (/contrato|arrendamento/.test(n)) return "contrato";
  // Fronteira à mão e não `\b`: o `_` de "IRS_PAI.pdf" conta como letra para o `\b`.
  if (/(^|[^a-z])irs([^a-z]|$)|modelo.?3|anexo.?f|declaracao/.test(n)) return "irs";
  if (/carta|minuta|interpela|oposicao|revogacao|cessao|atualizacao/.test(n)) return "carta";
  return "outro";
}
