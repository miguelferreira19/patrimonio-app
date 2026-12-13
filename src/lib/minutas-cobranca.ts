// Texto das cartas de cobrança e do acordo de pagamento. Módulo PURO (sem I/O nem React).
//
// Registo de escritório: um facto por parágrafo, valores e meses exatos, artigo citado,
// prazo em dias com data limite, consequência dita sem adjetivos. O cabeçalho, a data, a
// saudação e a assinatura não estão aqui: montam-se em `minutas-folha.ts`.
//
// Base legal usada (Código Civil): art. 1038.º, alínea a) (pagar a renda); art. 1041.º
// (mora: indemnização de 20%, que cessa se o contrato for resolvido por falta de
// pagamento); art. 1083.º, n.º 3 (mora superior a três meses); art. 1084.º (resolução por
// comunicação); arts. 405.º e 781.º (acordo e vencimento antecipado).

import { addMonthsKey, endOfMonthISO, fmtEur, mesPorExtenso, monthLabel } from "./format";
import type { Minuta, MinutaDados } from "./minutas";
import { fmtIban } from "./validar";

export type DividaDaCarta = { meses: Array<{ mes: string; valor: number }>; total: number };

export const LINHA = "________________________";
/** Dias de calendário dados ao arrendatário a contar da data da carta. Cobre o correio. */
export const PRAZO_PAGAMENTO_DIAS = 15;
export const PRAZO_RESTITUICAO_DIAS = 30;

export const NOTAS_COBRANCA = {
  lembrete: "Art. 1038.º, alínea a), do Código Civil (obrigação de pagar a renda). Prazo de 15 dias a contar da data da carta. Enviar por carta registada com aviso de receção.",
  interpelacao: "Art. 1041.º do Código Civil: indemnização de 20% por mora, que não é devida se o contrato for resolvido por falta de pagamento. Prazo de 15 dias a contar da data da carta. Enviar por carta registada com aviso de receção.",
  resolucao: "Arts. 1083.º, n.º 3, e 1084.º do Código Civil; arts. 9.º e 10.º da Lei n.º 6/2006 (forma da comunicação). Confirmar que a mora é igual ou superior a três meses antes de enviar. Rever com advogado antes de enviar.",
  acordo: "Acordo de regularização de dívida, nos termos da liberdade contratual (art. 405.º do Código Civil), com vencimento antecipado das prestações em falta (art. 781.º).",
};

// ---------- datas e números ----------

export function dataPorExtenso(iso: string | null | undefined): string {
  return iso ? `${Number(iso.slice(8, 10))} de ${mesPorExtenso(iso, true)}` : LINHA;
}

export function somaDias(iso: string, dias: number): string {
  const data = new Date(`${iso}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

export function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

function centimos(valor: number): number {
  const n = Math.round((valor + Number.EPSILON) * 100);
  if (!Number.isFinite(valor) || valor < 0 || !Number.isSafeInteger(n)) {
    throw new Error("O valor monetário deve ser finito, não negativo e expresso em cêntimos seguros.");
  }
  return n;
}

const UNIDADES = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove",
  "dez", "onze", "doze", "treze", "catorze", "quinze", "dezasseis", "dezassete", "dezoito", "dezanove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function numeroPorExtenso(n: number): string {
  if (n < 20) return UNIDADES[n];
  if (n === 100) return "cem";
  if (n < 1000) {
    const escala = n < 100 ? 10 : 100;
    const inicio = (n < 100 ? DEZENAS : CENTENAS)[Math.floor(n / escala)];
    return inicio + (n % escala ? ` e ${numeroPorExtenso(n % escala)}` : "");
  }
  const escala = n < 1e6 ? 1000 : n < 1e12 ? 1e6 : 1e12;
  const grupo = Math.floor(n / escala);
  const unidade = escala === 1000 ? "mil" : escala === 1e6 ? "milhão" : "bilião";
  const plural = escala === 1000 ? "mil" : escala === 1e6 ? "milhões" : "biliões";
  const inicio = grupo === 1 && escala === 1000 ? "mil" :
    `${numeroPorExtenso(grupo)} ${grupo === 1 ? unidade : plural}`;
  const resto = n % escala;
  return inicio + (resto ? `${resto < 100 || resto % 100 === 0 ? " e " : " "}${numeroPorExtenso(resto)}` : "");
}

export function valorComExtenso(valor: number): string {
  const n = centimos(valor);
  const euros = Math.floor(n / 100);
  const cents = n % 100;
  const ligacao = euros > 0 && euros % 1e6 === 0 ? " de " : " ";
  const inteiro = `${numeroPorExtenso(euros)}${ligacao}${euros === 1 ? "euro" : "euros"}`;
  const fracao = cents ? ` e ${numeroPorExtenso(cents)} ${cents === 1 ? "cêntimo" : "cêntimos"}` : "";
  return `${fmtEur(n / 100, 2)} (${inteiro}${fracao})`;
}

// ---------- peças comuns ----------

/** Mais de um senhorio: a carta passa a falar no plural (vimos, senhorios). */
export function plural(d: MinutaDados): boolean {
  return (d.senhorios?.length ?? 1) > 1;
}
export const papel = (d: MinutaDados) => (plural(d) ? "senhorios" : "senhorio");
export const verbo = (d: MinutaDados, singular: string, pl: string) => (plural(d) ? pl : singular);

export function identificaLocado(d: MinutaDados): string {
  const numero = d.contratoNo ? `, com o n.º ${d.contratoNo} no Portal das Finanças` : "";
  const inicio = d.inicio ? `, com início em ${dataPorExtenso(d.inicio)}` : "";
  return `contrato de arrendamento da fração sita em ${d.morada}${numero}${inicio}, ` +
    `cuja renda mensal em vigor é de ${fmtEur(d.renda, 2)}`;
}

function juntar(partes: string[]): string {
  return partes.length < 2 ? partes.join("") :
    `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

/** Dois parágrafos: que meses e quanto cada um, e o total. */
export function textoDivida(divida: DividaDaCarta | undefined): string[] {
  if (!divida || divida.meses.length === 0) {
    return [`Encontram-se em dívida as rendas dos meses de ${LINHA}, no valor de ${LINHA}.`,
      `O valor total em dívida é de ${LINHA}.`];
  }
  const meses = [...divida.meses].sort((a, b) => a.mes.localeCompare(b.mes));
  const partes = meses.map((m) => `${mesPorExtenso(m.mes, true)} (${fmtEur(centimos(m.valor) / 100, 2)})`);
  const frase = meses.length === 1 ? `Encontra-se em dívida a renda de ${partes[0]}.` :
    `Encontram-se em dívida as rendas de ${juntar(partes.map((p, i) => (i === 0 ? p : `de ${p}`)))}.`;
  return [frase, `O valor total em dívida é de ${valorComExtenso(divida.total)}.`];
}

export function indemnizacao(divida: DividaDaCarta | undefined): string {
  return divida ? fmtEur(Math.round(centimos(divida.total) * 0.2) / 100, 2) : LINHA;
}

const formaPagamento = (d: MinutaDados) =>
  `A transferência bancária deve ser feita para o IBAN ${d.senhorioIban ? fmtIban(d.senhorioIban) : LINHA}, ` +
  "com indicação dos meses a que respeita.";

// ---------- as quatro peças de cobrança ----------

export function minutaLembrete(d: MinutaDados, divida = d.divida): Minuta {
  const limite = dataPorExtenso(somaDias(d.hoje, PRAZO_PAGAMENTO_DIAS));
  return {
    assunto: "Rendas por pagar",
    formato: "carta", registada: true,
    paragrafos: [
      `Na qualidade de ${papel(d)} no contrato de arrendamento identificado em referência, ` +
        `${verbo(d, "venho", "vimos")} recordar a V. Ex.ª que se encontram por pagar rendas já vencidas.`,
      ...textoDivida(divida),
      "Nos termos do artigo 1038.º, alínea a), do Código Civil, V. Ex.ª está obrigado(a) a pagar a renda.",
      `O pagamento deve ser regularizado até ao dia ${limite}, ou seja, no prazo de ${PRAZO_PAGAMENTO_DIAS} dias a contar da data desta carta.`,
      formaPagamento(d),
      `Caso o pagamento já tenha sido efetuado, ${verbo(d, "solicito", "solicitamos")} o envio do respetivo comprovativo.`,
      "Qualquer impossibilidade de pagar nessa data deve ser comunicada por escrito antes de ela terminar.",
      "Na falta de pagamento até ao dia indicado, será enviada interpelação formal, com a indemnização prevista no artigo 1041.º do Código Civil.",
    ],
    assinaturas: ["O Senhorio"], nota: NOTAS_COBRANCA.lembrete,
  };
}

export function minutaInterpelacao(d: MinutaDados, divida = d.divida): Minuta {
  const limite = dataPorExtenso(somaDias(d.hoje, PRAZO_PAGAMENTO_DIAS));
  const meses = divida?.meses.length ?? 0;
  return {
    assunto: "Interpelação para pagamento de rendas",
    formato: "carta", registada: true,
    paragrafos: [
      `Na qualidade de ${papel(d)} no contrato de arrendamento identificado em referência, ` +
        `${verbo(d, "venho", "vimos")} interpelar V. Ex.ª para o pagamento das rendas vencidas e não pagas.`,
      ...textoDivida(divida),
      `Fica V. Ex.ª interpelado(a) para pagar o valor total em dívida até ao dia ${limite}, ` +
        `no prazo de ${PRAZO_PAGAMENTO_DIAS} dias a contar da data desta carta.`,
      formaPagamento(d),
      `Nos termos do artigo 1041.º do Código Civil, a mora no pagamento da renda confere ${plural(d) ? "aos senhorios" : "ao senhorio"} o direito ` +
        `a uma indemnização igual a 20% do valor em dívida, que neste caso é de ${indemnizacao(divida)}, ` +
        "salvo se o contrato for resolvido com fundamento na falta de pagamento.",
      ...(meses >= 3 ? [`A mora abrange ${meses} meses. Nos termos do artigo 1083.º, n.º 3, do Código Civil, a mora igual ou superior a três meses no pagamento da renda é fundamento de resolução do contrato.`] : []),
      `Se o pagamento não for efetuado até ao dia indicado, ${verbo(d, "o senhorio exigirá", "os senhorios exigirão")} judicialmente o valor em dívida e a indemnização referida, e ${verbo(d, "poderá", "poderão")} resolver o contrato nos termos dos artigos 1083.º e 1084.º do Código Civil.`,
      `Caso o pagamento já tenha sido efetuado, ${verbo(d, "solicito", "solicitamos")} o envio do respetivo comprovativo.`,
    ],
    assinaturas: ["O Senhorio"], nota: NOTAS_COBRANCA.interpelacao,
  };
}

export function minutaResolucao(d: MinutaDados, divida = d.divida): Minuta {
  const limite = dataPorExtenso(somaDias(d.hoje, PRAZO_RESTITUICAO_DIAS));
  return {
    assunto: "Resolução do contrato de arrendamento por falta de pagamento da renda",
    formato: "carta", registada: true,
    paragrafos: [
      `Na qualidade de ${papel(d)} no contrato de arrendamento identificado em referência, ` +
        `${verbo(d, "venho", "vimos")} comunicar o seguinte.`,
      ...textoDivida(divida),
      "Nos termos do artigo 1083.º, n.º 3, do Código Civil, é inexigível ao senhorio a manutenção do arrendamento " +
        "em caso de mora igual ou superior a três meses no pagamento da renda.",
      "Com este fundamento, e ao abrigo do artigo 1084.º, n.º 1, do Código Civil, " +
        `${verbo(d, "comunico", "comunicamos")} a resolução do contrato de arrendamento.`,
      "Esta comunicação é feita por carta registada com aviso de receção, nos termos dos artigos 9.º e 10.º da Lei n.º 6/2006, de 27 de fevereiro.",
      "Nos termos do artigo 1084.º, n.º 3, do Código Civil, a resolução fica sem efeito se V. Ex.ª puser fim à mora no prazo de um mês.",
      `Se a mora não cessar nesse prazo, o locado deve ser restituído, livre de pessoas e bens, até ao dia ${limite}, ` +
        `no prazo de ${PRAZO_RESTITUICAO_DIAS} dias a contar da data desta carta.`,
      `Findo esse prazo, ${verbo(d, "o senhorio recorrerá", "os senhorios recorrerão")} aos meios legais, designadamente ao procedimento especial de despejo previsto na Lei n.º 6/2006.`,
    ],
    assinaturas: ["O Senhorio"], nota: NOTAS_COBRANCA.resolucao,
  };
}

// ---------- acordo de pagamento ----------

function acordoComPlano(d: MinutaDados, total: string, prestacoes: string[]): Minuta {
  const meses = [...(d.divida?.meses ?? [])].sort((a, b) => a.mes.localeCompare(b.mes))
    .map((m) => mesPorExtenso(m.mes, true));
  const referidas = meses.length ? juntar(meses) : LINHA;
  return {
    assunto: "Acordo de pagamento de rendas em atraso",
    formato: "acordo", registada: false,
    paragrafos: [
      `Entre ${d.senhorio}, NIF ${d.senhorioNif ?? LINHA}, como primeiro outorgante e senhorio, e ` +
        `${d.inquilino}, NIF ${d.inquilinoNif ?? LINHA}, como segundo outorgante e arrendatário, ` +
        "é celebrado, ao abrigo do artigo 405.º do Código Civil, o presente acordo, que se rege pelas cláusulas seguintes.",
      `Cláusula 1.ª. O acordo respeita ao ${identificaLocado(d)}.`,
      `Cláusula 2.ª. O arrendatário reconhece dever ao senhorio a quantia de ${total}, relativa às rendas de ${referidas}.`,
      "Cláusula 3.ª. O arrendatário paga esta quantia em prestações, nas datas e pelos valores seguintes.",
      ...prestacoes,
      "Cláusula 4.ª. O valor de cada prestação acresce à renda corrente, que continua a ser paga nos termos do contrato de arrendamento.",
      "Cláusula 5.ª. A falta de pagamento de uma prestação na data do seu vencimento determina o vencimento imediato de todas as restantes, nos termos do artigo 781.º do Código Civil.",
      "Cláusula 6.ª. O acordo é feito em duplicado, ficando um exemplar assinado com cada parte.",
    ],
    assinaturas: ["O Senhorio", "O Arrendatário"], nota: NOTAS_COBRANCA.acordo,
  };
}

export function minutaAcordoPorPreencher(d: MinutaDados): Minuta {
  return acordoComPlano(d, d.divida ? valorComExtenso(d.divida.total) : LINHA,
    [`A prestação n.º ${LINHA}, no valor de ${LINHA}, vence em ${LINHA}.`]);
}

function exigirPlanoValido(plano: { divida: number; prestacoes: number; primeira: string }, total: number) {
  if (!Number.isFinite(plano.divida) || !Number.isSafeInteger(total) || total < 1 ||
      Math.abs(plano.divida * 100 - total) > 1e-6) {
    throw new Error("A dívida deve ser positiva e corresponder a um número exato de cêntimos.");
  }
  if (!Number.isSafeInteger(plano.prestacoes) || plano.prestacoes < 1 || plano.prestacoes > total) {
    throw new Error("O número de prestações deve ser inteiro, pelo menos 1, sem prestações inferiores a um cêntimo.");
  }
  const data = new Date(`${plano.primeira}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(plano.primeira) || !Number.isFinite(data.getTime()) ||
      data.toISOString().slice(0, 10) !== plano.primeira) {
    throw new Error("A data da primeira prestação deve ser uma data válida no formato AAAA-MM-DD.");
  }
}

export function minutaAcordo(
  d: MinutaDados, plano: { divida: number; prestacoes: number; primeira: string },
): Minuta {
  const total = Math.round((plano.divida + Number.EPSILON) * 100);
  exigirPlanoValido(plano, total);
  const base = Math.floor(total / plano.prestacoes);
  const prestacoes = Array.from({ length: plano.prestacoes }, (_, i) => {
    const mes = addMonthsKey(plano.primeira, i);
    const dia = Math.min(Number(plano.primeira.slice(8)), Number(endOfMonthISO(mes).slice(8)));
    const vencimento = `${mes.slice(0, 8)}${String(dia).padStart(2, "0")}`;
    const valor = i === plano.prestacoes - 1 ? total - base * i : base;
    return `A prestação n.º ${i + 1}, no valor de ${fmtEur(valor / 100, 2)}, vence em ${dataPorExtenso(vencimento)}.`;
  });
  return acordoComPlano(d, valorComExtenso(total / 100), prestacoes);
}

/** Mensagem curta (SMS ou WhatsApp) para o primeiro contacto. Não é a carta. */
export function textoCurto(_tipo: "lembrete", d: MinutaDados, divida: DividaDaCarta): string {
  const meses = [...divida.meses].sort((a, b) => a.mes.localeCompare(b.mes));
  const periodo = meses.map((m) => monthLabel(m.mes)).join(", ");
  const resumo = meses.length ? `${meses.length} meses, de ${monthLabel(meses[0].mes)} a ${monthLabel(meses[meses.length - 1].mes)}` : "meses por confirmar";
  const final = ` Total: ${fmtEur(centimos(divida.total) / 100, 2)}. Pagamento até ${dataPorExtenso(somaDias(d.hoje, PRAZO_PAGAMENTO_DIAS))}. Qualquer impossibilidade deve ser comunicada antes dessa data.`;
  const referencia = d.fracaoRef.trim().replace(/\s+/g, " ").slice(0, 60);
  const inicio = `Rendas por pagar (${referencia}): `;
  return inicio + (inicio.length + periodo.length + final.length <= 400 ? periodo : resumo) + final;
}
