// A folha da carta em parágrafos de .docx. Módulo PURO.
//
// Disposição de carta portuguesa: remetente e menção de registo à esquerda, destinatário
// recuado para a metade direita da folha, local e data, assunto a negrito, referência, corpo
// justificado e, no fim, a linha de assinatura com o nome dos senhorios por baixo.
import type { DocxParagrafo } from "./docx";
import type { Folha } from "./minutas-folha";

/** 8,5 cm em twips: o destinatário começa a meio da folha. */
const RECUO_DESTINATARIO = 4820;
/** 8 cm: a linha de assinatura não vai de margem a margem. */
const LARGURA_ASSINATURA = 4800;
const A_ESQUERDA = "left" as const;

export function paragrafosDaFolha(f: Folha): DocxParagrafo[] {
  const carta = f.abertura !== null;
  const bloco = (linhas: string[], espacoDepois: number, extra: Partial<DocxParagrafo> = {}) =>
    linhas.length ? [{ texto: linhas.join("\n"), alinhamento: A_ESQUERDA, espacoDepois, ...extra }] : [];
  return [
    ...(f.titulo ? [{ texto: f.titulo, negrito: true, alinhamento: "center" as const, espacoDepois: 360 }] : []),
    ...bloco(f.remetente, 240),
    ...(f.mencao ? [{ texto: f.mencao, negrito: true, alinhamento: A_ESQUERDA, espacoDepois: 240 }] : []),
    ...bloco(f.destinatario, 360, { recuoEsquerdo: RECUO_DESTINATARIO }),
    ...(carta ? [{ texto: f.localData, alinhamento: A_ESQUERDA, espacoDepois: 360 }] : []),
    ...(f.assunto ? [{ texto: `Assunto: ${f.assunto}`, negrito: true, alinhamento: A_ESQUERDA, espacoDepois: 120 }] : []),
    ...(f.referencia ? [{ texto: `Referência: ${f.referencia}`, alinhamento: A_ESQUERDA, espacoDepois: 280 }] : []),
    ...(f.abertura ? [{ texto: f.abertura, alinhamento: A_ESQUERDA, espacoDepois: 200 }] : []),
    ...f.corpo.map((texto) => ({ texto, espacoDepois: 200 })),
    ...(f.fecho ? [{ texto: f.fecho, alinhamento: A_ESQUERDA, espacoDepois: 840, manterComSeguinte: true }] : []),
    // O acordo não tem fecho: o local e a data vêm no fim do texto, antes das assinaturas.
    ...(carta ? [] : [{ texto: f.localData, alinhamento: A_ESQUERDA, espacoDepois: 840, manterComSeguinte: true }]),
    ...f.assinaturas.map((a) => ({
      texto: [a.legenda, ...a.nomes].join("\n"), alinhamento: A_ESQUERDA, espacoDepois: 840,
      linhaAcima: { recuoDireito: 11906 - 2 * 1418 - LARGURA_ASSINATURA }, manterComSeguinte: false,
    })),
  ];
}
