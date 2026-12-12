// Texto das cartas sobre o próprio contrato: oposição à renovação e atualização da renda.
// Módulo PURO. Mesmo registo das cartas de cobrança (ver `minutas-cobranca.ts`).
//
// Base legal: art. 1097.º do Código Civil (oposição à renovação pelo senhorio); art. 1043.º
// (restituição do locado); art. 24.º da Lei n.º 6/2006 (NRAU: atualização anual da renda,
// coeficiente publicado pelo INE, comunicação escrita com 30 dias de antecedência).

import { addMonthsKey, fmtEur } from "./format";
import {
  LINHA, dataPorExtenso, diasEntre, papel, somaDias, verbo,
} from "./minutas-cobranca";
import type { Minuta, MinutaDados } from "./minutas";

export const NOTA_OPOSICAO = "Art. 1097.º do Código Civil: a comunicação tem de chegar ao arrendatário com " +
  "a antecedência mínima de 240 dias (prazo ou renovação de 6 anos ou mais), 120 dias (1 a menos de 6 anos) " +
  "ou 60 dias (menos de 1 ano) antes do termo. A oposição do senhorio só produz efeitos depois de " +
  "decorridos três anos de contrato. Confirmar o prazo em curso e o termo. Enviar por carta registada com aviso de receção. " +
  "Rever com advogado antes de enviar.";

export function minutaOposicao(d: MinutaDados): Minuta {
  const fim = d.fimContrato ?? null;
  const dias = fim ? diasEntre(d.hoje, fim) : null;
  const termo = dataPorExtenso(fim);
  return {
    assunto: "Oposição à renovação do contrato de arrendamento",
    formato: "carta", registada: true,
    paragrafos: [
      `Na qualidade de ${papel(d)} no contrato de arrendamento identificado em referência, ` +
        `${verbo(d, "comunico", "comunicamos")} a oposição à renovação do contrato, nos termos do artigo 1097.º do Código Civil.`,
      `O prazo em curso do contrato termina no dia ${termo}.`,
      `Esta comunicação é feita com ${dias ?? LINHA} dias de antecedência em relação a essa data.`,
      "O contrato cessa nessa data e não se renova.",
      "Até à cessação mantém-se a obrigação de pagar a renda, nos termos do artigo 1038.º, alínea a), do Código Civil.",
      `No dia ${termo} o locado deve ser restituído, livre de pessoas e bens, no estado em que foi recebido, ` +
        "salvo as deteriorações inerentes a uma prudente utilização, nos termos do artigo 1043.º do Código Civil.",
      `A entrega das chaves e a vistoria do locado realizam-se nesse dia, devendo V. Ex.ª contactar ${verbo(d, "o senhorio", "os senhorios")} para fixar a hora.`,
    ],
    assinaturas: ["O Senhorio"],
    nota: d.antecedenciaDias ? `${NOTA_OPOSICAO} Antecedência registada no contrato: ${d.antecedenciaDias} dias.` : NOTA_OPOSICAO,
  };
}

export interface AtualizacaoRenda {
  ano: number;
  coeficiente: number;
  novaRenda: number;
  /** ISO. A partir de quando a renda é atualizável. */
  desde: string;
}

export const MINUTA_RENDA = {
  label: "Atualização de renda",
  descricao: "Comunicação da subida anual pelo coeficiente publicado em Diário da República.",
  base: "Artigo 24.º da Lei n.º 6/2006 (Novo Regime do Arrendamento Urbano)",
  nota: "Art. 24.º da Lei n.º 6/2006: comunicar por escrito o coeficiente e a nova renda com pelo menos 30 dias de antecedência. A data de efeitos da carta nunca é anterior a 30 dias depois da data da carta. Enviar por carta registada com aviso de receção.",
  envio: "registada" as const,
};

/** Primeiro dia com efeitos: a data de elegibilidade, ou, se a carta sair em cima da hora,
 *  o dia 1 do mês que cumpre os 30 dias de antecedência. */
export function efeitosDaRenda(hoje: string, desde: string): string {
  const minimo = somaDias(hoje, 30);
  if (desde >= minimo) return desde;
  return minimo.endsWith("-01") ? minimo : addMonthsKey(minimo, 1);
}

export function minutaAtualizacaoRenda(d: MinutaDados, a: AtualizacaoRenda): Minuta {
  const efeitos = dataPorExtenso(efeitosDaRenda(d.hoje, a.desde));
  return {
    assunto: "Atualização anual da renda",
    formato: "carta", registada: true,
    paragrafos: [
      `Na qualidade de ${papel(d)} no contrato de arrendamento identificado em referência, ` +
        `${verbo(d, "comunico", "comunicamos")} a atualização anual da renda, nos termos do artigo 24.º da Lei n.º 6/2006, de 27 de fevereiro.`,
      `A renda mensal em vigor é de ${fmtEur(d.renda, 2)}.`,
      `O coeficiente de atualização aplicável é de ${a.coeficiente.toFixed(4).replace(".", ",")}, ` +
        `fixado para o ano de ${a.ano} e publicado pelo Instituto Nacional de Estatística em Diário da República.`,
      `A nova renda mensal é de ${fmtEur(a.novaRenda, 2)}.`,
      `A nova renda produz efeitos a partir do dia ${efeitos}.`,
      "Esta comunicação é feita com a antecedência mínima de 30 dias exigida pela lei.",
      "A partir dessa data, as rendas devem ser pagas pelo novo valor.",
    ],
    assinaturas: ["O Senhorio"], nota: MINUTA_RENDA.nota,
  };
}
