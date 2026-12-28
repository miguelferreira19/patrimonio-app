import type { DocumentoArquivado } from "@/components/documentos/lista";
import { escopoSeguro, tipoDoDocumento } from "@/lib/documentos";
import { fmtDate, fmtEur, monthLabel } from "@/lib/format";
import { ESTADO_MES_LABEL } from "@/lib/monthcell";
import type { LinhaDeRenda } from "@/lib/portfolio/rendas";
import type { Contract, Payment, Property } from "@/lib/types";

export function diaHabitual(datas: Array<string | null>, hoje: string): number | null {
  const inicio = new Date(`${hoje}T00:00:00Z`);
  inicio.setUTCMonth(inicio.getUTCMonth() - 11, 1);
  const limite = inicio.toISOString().slice(0, 10);
  const dias = datas.filter((iso): iso is string => {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso < limite || iso > hoje) return false;
    const data = new Date(`${iso}T00:00:00Z`);
    return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === iso;
  }).map((iso) => Number(iso.slice(8, 10))).sort((a, b) => a - b);
  if (!dias.length) return null;
  const meio = Math.floor(dias.length / 2);
  return Math.round(dias.length % 2 ? dias[meio] : (dias[meio - 1] + dias[meio]) / 2);
}

type Tira = LinhaDeRenda["tira"];

/** N.º 18: o que entrou (líquido) nos meses da tira. Uma renda adiantada fica de fora. */
export function recebidoNaTira(
  pagamentos: Array<Pick<Payment, "contract_id" | "ref_month" | "amount">>, contratos: string[], tira: Tira,
): number {
  const ids = new Set(contratos), meses = new Set(tira.map((m) => m.chave.slice(0, 7)));
  const soma = pagamentos.filter((p) => ids.has(p.contract_id) && meses.has(p.ref_month.slice(0, 7)))
    .reduce((s, p) => s + Math.round(p.amount * 100), 0);
  return soma / 100;
}

/** A tira em palavras: "10 pagos · 1 em atraso". Sem contrato não conta. */
export function contagemDeEstados(tira: Tira): string {
  return (["pago", "atraso", "por_esclarecer", "por_receber", "sem_info"] as const).flatMap((estado) => {
    const n = tira.filter((m) => m.estado === estado).length;
    const rotulo = estado === "pago" && n > 1 ? "pagos" : ESTADO_MES_LABEL[estado].toLowerCase();
    return n ? [`${n} ${rotulo}`] : [];
  }).join(" · ");
}

/** "mar e abr 2026"; o ano só se repete quando muda. */
export function listaDeMeses(meses: string[]): string {
  const nomes = meses.map((m, i) => monthLabel(m, meses[i + 1]?.slice(0, 4) !== m.slice(0, 4)));
  return nomes.length < 2 ? nomes.join("") : `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}

export const mesesPorEsclarecer = (tira: Tira) => tira.filter((m) => m.estado === "por_esclarecer").map((m) => m.chave);

type LinhaDoResumo = Pick<LinhaDeRenda,
  "nome" | "fracoes" | "estado" | "valorEmAtraso" | "mesesEmFalta" | "ultimoMesPago" | "rendaMensal" | "tira">;

/** Ex-inquilino: nenhum mês da tira tem contrato e não há renda a correr. */
export const semContratoAtivo = (l: Pick<LinhaDeRenda, "tira" | "rendaMensal">) =>
  l.rendaMensal === 0 && l.tira.length > 0 && l.tira.every((m) => m.estado === "fora");

function estadoPorExtenso(l: LinhaDoResumo): string {
  if (semContratoAtivo(l)) return "Contrato cessado";
  if (l.estado === "em_atraso") {
    const n = l.mesesEmFalta.length;
    return `Em atraso: ${fmtEur(l.valorEmAtraso)}, ${n} ${n === 1 ? "mês" : "meses"} (${listaDeMeses(l.mesesEmFalta)})`;
  }
  const ultimo = l.ultimoMesPago ? `último mês pago: ${monthLabel(l.ultimoMesPago)}` : "sem mês pago";
  return `${l.estado === "sem_informacao" ? "Sem informação" : "Em dia"}, ${ultimo}`;
}

/** N.º 31: o que se partilha. Só lê os campos da linha: nunca NIF, contactos, contrato ou ligações. */
export function resumoParaPartilhar(l: LinhaDoResumo, hoje: string): string {
  const esclarecer = mesesPorEsclarecer(l.tira);
  return [
    l.nome,
    l.fracoes.join(" · "),
    estadoPorExtenso(l),
    l.rendaMensal > 0 ? `Renda: ${fmtEur(l.rendaMensal, l.rendaMensal % 1 ? 2 : 0)} por mês` : "",
    esclarecer.length ? `Por esclarecer: ${listaDeMeses(esclarecer)}` : "",
    `Resumo de ${fmtDate(hoje)}`,
  ].filter(Boolean).join("\n");
}

type Navegador = {
  share?: (dados: { title: string; text: string }) => Promise<void>;
  clipboard?: { writeText: (texto: string) => Promise<void> };
};

/** Partilha; sem partilha copia; sem cópia resta mostrar o texto. Cancelar não é erro. */
export async function partilharTexto(nav: Navegador, title: string, text: string) {
  if (nav.share) {
    try {
      await nav.share({ title, text });
      return "partilhado" as const;
    } catch (erro) {
      if ((erro as Error).name === "AbortError") return "cancelado" as const;
    }
  }
  try {
    await nav.clipboard!.writeText(text);
    return "copiado" as const;
  } catch {
    return "mostrar" as const;
  }
}

export type ContratoNoArquivo = { tipo: "abrir"; url: string } | { tipo: "ver" | "sem" | "indisponivel" };

// `tipoDoDocumento` dá "contrato" a "minuta_contrato.pdf": estes são cartas, não o contrato.
const CARTA = /(^|[^a-z])(carta|minuta|interpelacao|oposicao|revogacao|cessao|atualizacao)([^a-z]|$)/i;

/** N.º 37: o ficheiro do contrato. `docs` null = não se leu o arquivo.
 *  `contratosDaFracao`: todos os contratos das frações com o mesmo artigo. */
export function contratoNoArquivo(
  docs: Array<Pick<DocumentoArquivado, "escopo" | "nome" | "url">> | null,
  contract: Pick<Contract, "pf_contract_no">,
  property: Pick<Property, "matriz_article">,
  contratosDaFracao: unknown[],
): ContratoNoArquivo {
  if (!docs) return { tipo: "indisponivel" };
  const artigo = property.matriz_article?.trim(); // sem artigo o escopo seria "geral"
  const candidatos = artigo ? docs.filter((d) => d.escopo === escopoSeguro(artigo)
    && tipoDoDocumento(d.nome) === "contrato" && !CARTA.test(d.nome)) : [];
  if (!candidatos.length) return { tipo: "sem" };
  const numero = contract.pf_contract_no?.replace(/\D/g, "");
  const comNumero = numero ? candidatos.filter((d) => new RegExp(`(?<!\\d)${numero}(?!\\d)`).test(d.nome)) : [];
  const unico = comNumero.length === 1 ? comNumero[0]
    : !comNumero.length && candidatos.length === 1 && contratosDaFracao.length === 1 ? candidatos[0] : null;
  if (!unico) return { tipo: "ver" };
  return unico.url ? { tipo: "abrir", url: unico.url } : { tipo: "indisponivel" };
}
