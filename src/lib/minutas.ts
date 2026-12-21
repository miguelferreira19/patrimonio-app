// MINUTAS de correspondência do senhorio. Módulo PURO: texto, nada de I/O nem de React.
//
// Porquê aqui e não dentro da página: o texto de uma minuta é conhecimento de domínio com
// artigos do Código Civil lá dentro, e vai ser lido e corrigido por quem percebe de
// arrendamento, não por quem percebe de JSX. Separado, lê-se de uma sentada.
//
// Todas saem com espaços em branco onde a app não sabe (o novo arrendatário de uma cessão,
// os meses em dívida). Preencher à mão é honesto; inventar um número numa carta que produz
// efeitos jurídicos não é.

import { fmtDate } from "./format";
import {
  NOTAS_COBRANCA, identificaLocado, minutaAcordoPorPreencher,
  minutaInterpelacao, minutaLembrete, minutaResolucao, type DividaDaCarta,
} from "./minutas-cobranca";
import { MINUTA_RENDA, NOTA_OPOSICAO, minutaOposicao } from "./minutas-contrato";
import { sugestaoDeCarta } from "./portfolio/cartas";
export { minutaAcordo, textoCurto } from "./minutas-cobranca";
export type { DividaDaCarta } from "./minutas-cobranca";
export { MINUTA_RENDA, minutaAtualizacaoRenda } from "./minutas-contrato";
export type { AtualizacaoRenda } from "./minutas-contrato";

export type MinutaTipo = "cessao" | "oposicao" | "interpelacao" | "revogacao" |
  "lembrete" | "resolucao" | "acordo";

export interface Senhorio { nome: string; nif: string | null }

export interface MinutaDados {
  /** Nome(s) do(s) senhorio(s), já juntos ("A e B"); com NIF só quando há um. */
  senhorio: string;
  senhorioNif: string | null;
  /** Todos os senhorios da fração, por quota. Quando existe, manda sobre `senhorio`. */
  senhorios?: Senhorio[];
  /** Morada do remetente (de Senhorios) e localidade da carta; em branco quando faltam. */
  senhorioMorada?: string | null;
  /** IBAN do primeiro senhorio que o tenha, normalizado (sem espaços). */
  senhorioIban?: string | null;
  localidade?: string | null;
  inquilino: string;
  inquilinoNif: string | null;
  /** Morada completa da fração, para identificar o locado. */
  morada: string;
  /** Referência curta da fração (morada ou nome), para o assunto. */
  fracaoRef: string;
  contratoNo: string | null;
  inicio: string | null;
  renda: number;
  /** Hoje, ISO. */
  hoje: string;
  divida?: DividaDaCarta;
  /** Termo do prazo em curso e antecedência usada, quando confirmados no contrato. */
  fimContrato?: string | null;
  antecedenciaDias?: number | null;
}

export interface Minuta {
  /** Curto: sai em "Assunto:" nas cartas e como título nos acordos. */
  assunto: string;
  /** "carta" tem remetente, destinatário, saudação e fecho; "acordo" é um texto a duas vozes. */
  formato: "carta" | "acordo";
  /** Leva a menção "Carta registada com aviso de receção" no topo. */
  registada: boolean;
  /** Só o corpo: sem saudação nem fecho, que vêm de `minutas-folha.ts`. */
  paragrafos: string[];
  /** Legendas das linhas de assinatura, na ordem em que saem na folha. */
  assinaturas: string[];
  /** Aviso legal específico desta minuta (prazos, condições). */
  nota: string;
}

export interface MinutaSpec {
  label: string;
  /** Uma linha, para o cartão de escolha. */
  descricao: string;
  /** Base legal, mostrada no ecrã (não na carta impressa). */
  base: string;
  /** Apenas para o rodapé da página da app, nunca para o corpo da carta. */
  nota: string;
  envio: "simples" | "registada";
  construir(d: MinutaDados, divida?: DividaDaCarta): Minuta;
}

const LINHA = "________________________";

export const MINUTAS: Record<MinutaTipo, MinutaSpec> = {
  // ----------------------------------------------------------------
  cessao: {
    label: "Cessão da posição contratual",
    descricao: "O arrendatário sai e outra pessoa entra no mesmo contrato, com o acordo do senhorio.",
    base: "Artigos 424.º e seguintes, 1038.º alínea f) e 1059.º n.º 2 do Código Civil",
    nota: "Arts. 424.º e seguintes, 1038.º, alínea f), e 1059.º, n.º 2, do Código Civil: a cessão exige autorização do senhorio.",
    envio: "simples",
    construir: (d) => ({
      assunto: "Cessão da posição contratual no arrendamento",
      formato: "acordo", registada: false,
      paragrafos: [
        `Entre ${d.senhorio}, NIF ${d.senhorioNif ?? LINHA}, na qualidade de SENHORIO, ` +
          `${d.inquilino}, NIF ${d.inquilinoNif ?? LINHA}, na qualidade de CEDENTE, e ` +
          `${LINHA}, NIF ${LINHA}, na qualidade de CESSIONÁRIO, é celebrado o presente acordo.`,
        `Primeiro. O CEDENTE é arrendatário no ${identificaLocado(d)}.`,
        `Segundo. Pelo presente acordo, o CEDENTE cede ao CESSIONÁRIO a sua posição contratual ` +
          `naquele contrato, com efeitos a partir de ${LINHA}, transmitindo-lhe todos os direitos ` +
          `e obrigações que dele emergem.`,
        `Terceiro. O SENHORIO autoriza expressamente a cessão, nos termos exigidos pela alínea f) ` +
          `do artigo 1038.º e pelo n.º 2 do artigo 1059.º do Código Civil, sem o que a cessão lhe ` +
          `seria ineficaz.`,
        `Quarto. O CESSIONÁRIO declara conhecer e aceitar integralmente o contrato cedido, ` +
          `mantendo-se inalterados a renda, o prazo e as demais condições nele fixadas.`,
        `Quinto. As rendas vencidas e não pagas até à data da cessão, bem como quaisquer outras ` +
          `obrigações já vencidas, continuam a ser da responsabilidade do CEDENTE.`,
        `Sexto. A caução prestada, no valor de ${LINHA}, ${LINHA} (transmite-se ao CESSIONÁRIO ` +
          `ou é devolvida ao CEDENTE, conforme o que as partes acordarem).`,
        `Sétimo. O presente acordo é comunicado ao Portal das Finanças, com atualização do ` +
          `contrato de arrendamento e emissão dos recibos subsequentes em nome do CESSIONÁRIO.`,
      ],
      assinaturas: ["O Senhorio", "O Cedente (arrendatário atual)", "O Cessionário (novo arrendatário)"],
      nota:
        "Sem autorização escrita do senhorio a cessão é ineficaz perante ele. Depois de assinada, " +
        "atualizar o contrato no Portal das Finanças, senão os recibos continuam a sair em nome de " +
        "quem já saiu.",
    }),
  },

  // ----------------------------------------------------------------
  oposicao: {
    label: "Oposição à renovação",
    descricao: "Comunicação do senhorio a impedir que o contrato se renove no fim do prazo.",
    base: "Artigo 1097.º do Código Civil",
    nota: NOTA_OPOSICAO,
    envio: "registada",
    construir: minutaOposicao,
  },

  // ----------------------------------------------------------------
  interpelacao: {
    label: "Interpelação por rendas em atraso",
    descricao: "Aviso formal de rendas não pagas, com o prazo e as consequências.",
    base: "Artigo 1041.º, n.º 1, do Código Civil",
    nota: NOTAS_COBRANCA.interpelacao,
    envio: "registada",
    construir: minutaInterpelacao,
  },
  lembrete: {
    label: "Lembrete de rendas em atraso",
    descricao: "Pedido de regularização de rendas vencidas, com prazo e data limite.",
    base: "Artigo 1038.º, alínea a), do Código Civil",
    nota: NOTAS_COBRANCA.lembrete,
    envio: "registada",
    construir: minutaLembrete,
  },
  resolucao: {
    label: "Aviso de resolução",
    descricao: "Comunicação da resolução do contrato por mora superior a três meses.",
    base: "Artigos 1083.º, n.º 3, e 1084.º do Código Civil e artigos 9.º e 10.º do NRAU",
    nota: NOTAS_COBRANCA.resolucao,
    envio: "registada",
    construir: minutaResolucao,
  },
  acordo: {
    label: "Acordo de pagamento",
    descricao: "Plano de regularização da dívida em prestações, além da renda corrente.",
    base: "Artigos 405.º e 781.º do Código Civil",
    nota: NOTAS_COBRANCA.acordo,
    envio: "simples",
    construir: minutaAcordoPorPreencher,
  },

  // ----------------------------------------------------------------
  revogacao: {
    label: "Revogação por acordo",
    descricao: "As duas partes acordam terminar o contrato numa data certa.",
    base: "Artigo 1082.º do Código Civil",
    nota: "Art. 1082.º do Código Civil: cessação do contrato por acordo entre senhorio e arrendatário.",
    envio: "simples",
    construir: (d) => ({
      assunto: "Revogação por acordo do contrato de arrendamento",
      formato: "acordo", registada: false,
      paragrafos: [
        `Entre ${d.senhorio}, NIF ${d.senhorioNif ?? LINHA}, na qualidade de SENHORIO, e ` +
          `${d.inquilino}, NIF ${d.inquilinoNif ?? LINHA}, na qualidade de ARRENDATÁRIO, é ` +
          `celebrado o presente acordo de revogação, nos termos do artigo 1082.º do Código Civil.`,
        `Primeiro. As partes são, respetivamente, senhorio e arrendatário no ${identificaLocado(d)}.`,
        `Segundo. As partes acordam em revogar o referido contrato, que cessa os seus efeitos em ` +
          `${LINHA}, data em que o locado será entregue livre de pessoas e bens.`,
        `Terceiro. O ARRENDATÁRIO declara ter pago todas as rendas vencidas até àquela data e ` +
          `obriga-se a liquidar os encargos que sejam da sua responsabilidade e ainda estejam por ` +
          `faturar, designadamente água, eletricidade e gás.`,
        `Quarto. A caução prestada, no valor de ${LINHA}, será devolvida ao ARRENDATÁRIO no prazo de ` +
          `${LINHA} dias após a entrega das chaves, deduzida do custo de eventuais reparações que ` +
          `não resultem do uso normal do locado.`,
        `Quinto. Com a entrega das chaves e o cumprimento do disposto nas cláusulas anteriores, as ` +
          `partes declaram nada mais ter a exigir uma da outra por conta deste contrato.`,
        `Sexto. A cessação é comunicada ao Portal das Finanças pelo senhorio.`,
      ],
      assinaturas: ["O Senhorio", "O Arrendatário"],
      nota:
        "Feito em duplicado, ficando um exemplar com cada parte. Não esquecer de dar baixa do " +
        "contrato no Portal das Finanças, senão continua a haver obrigação de emitir recibos.",
    }),
  },
};

export const MINUTA_TIPOS = Object.keys(MINUTAS) as MinutaTipo[];

export function isMinutaTipo(s: string): s is MinutaTipo {
  return Object.prototype.hasOwnProperty.call(MINUTAS, s);
}

// ----------------------------------------------------------------
// ENQUADRAMENTO: que cartas se aplicam A ESTA fração.
//
// A página de Documentos oferecia as cinco a toda a gente, sempre. Metade não servia
// para nada no contrato escolhido — uma oposição à renovação nos primeiros três anos é
// ineficaz (artigo 1097.º n.º 3), uma atualização de renda sem elegibilidade é uma carta
// que o arrendatário pode ignorar, e uma interpelação por rendas em atraso a quem está em
// dia é um erro que se manda por escrito. Oferecer uma carta é afirmar que ela se aplica.
//
// Continua a ser PURO: quem chama traz os factos já calculados (elegibilidade de renda do
// `calc.ts`, meses em atraso do `arrears.ts`). Este módulo não sabe ler a base de dados
// nem quer saber — é o que o deixa testável no `minutas.check.ts`.

export type MinutaChave = MinutaTipo | "renda";

/** Anos de vigência antes de o senhorio se poder opor à renovação (1097.º n.º 3). */
export const ANOS_ATE_OPOSICAO = 3;

export interface FactosDaFracao {
  /** Hoje, ISO. */
  hoje: string;
  temContratoAtivo: boolean;
  /** Início do contrato ativo, ISO. */
  inicioContrato: string | null;
  /** `rentUpdateEligibility(...).podeEnviarCarta` do contrato ativo. */
  rendaElegivel: boolean;
  /** `rentUpdateEligibility(...).eligibleSince`, para dizer a partir de quando. */
  rendaElegivelDesde: string | null;
  /** false quando não há nenhum coeficiente registado: a carta ficava sem o número. */
  temCoeficiente: boolean;
  /** Meses seguidos por liquidar, já sem os contratos de ritmo próprio (arrears.ts). */
  mesesEmAtraso: number;
}

export interface MinutaEnquadrada {
  chave: MinutaChave;
  label: string;
  descricao: string;
  base: string;
  nota: string;
  envio: "simples" | "registada";
  /** null quando a carta se aplica. Caso contrário, a razão, em PT-PT. */
  bloqueio: string | null;
}

/** Mesmo dia, `anos` anos depois. O 29 de fevereiro cai em 1 de março, que é o que o
 *  calendário faz e o que a contagem de prazos assume. */
function somaAnos(iso: string, anos: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + anos);
  return d.toISOString().slice(0, 10);
}

function bloqueioRenda(f: FactosDaFracao): string | null {
  return !f.temCoeficiente
    ? "Ainda não há coeficiente de atualização registado (regista-se em Admin)."
    : f.rendaElegivel
      ? null
      : f.rendaElegivelDesde
        ? `A renda deste contrato só é atualizável a partir de ${fmtDate(f.rendaElegivelDesde)}.`
        : "Falta a data de início do contrato para calcular a elegibilidade.";
}

function bloqueioOposicao(f: FactosDaFracao): string | null {
  return !f.inicioContrato
    ? "Falta a data de início do contrato para contar o prazo do artigo 1097.º."
    : f.hoje < somaAnos(f.inicioContrato, ANOS_ATE_OPOSICAO)
      ? `O senhorio só se pode opor à renovação a partir de ${fmtDate(
          somaAnos(f.inicioContrato, ANOS_ATE_OPOSICAO),
        )} (três anos de contrato).`
      : null;
}

/** Mantém as cartas bloqueadas na lista para a página poder explicar a razão. */
export function enquadrarMinutas(f: FactosDaFracao): MinutaEnquadrada[] {
  const semContrato = f.temContratoAtivo ? null : "A fração não tem contrato de arrendamento ativo.";
  const sugestao = sugestaoDeCarta(f.mesesEmAtraso);
  const cobranca = (["lembrete", "interpelacao", "resolucao"] as const).map((chave) => ({
    chave, ...resumo(chave),
    bloqueio: semContrato ?? (sugestao.opcoes.includes(chave) ? null : sugestao.motivo),
  }));

  return [
    {
      chave: "renda",
      label: MINUTA_RENDA.label,
      descricao: MINUTA_RENDA.descricao,
      base: MINUTA_RENDA.base,
      nota: MINUTA_RENDA.nota,
      envio: MINUTA_RENDA.envio,
      bloqueio: semContrato ?? bloqueioRenda(f),
    },
    ...cobranca,
    { chave: "acordo", ...resumo("acordo"),
      bloqueio: semContrato ?? (f.mesesEmAtraso > 0 ? null : "Sem rendas em atraso.") },
    { chave: "oposicao", ...resumo("oposicao"), bloqueio: semContrato ?? bloqueioOposicao(f) },
    { chave: "revogacao", ...resumo("revogacao"), bloqueio: semContrato },
    { chave: "cessao", ...resumo("cessao"), bloqueio: semContrato },
  ];
}

function resumo(tipo: MinutaTipo): Omit<MinutaSpec, "construir"> {
  const { label, descricao, base, nota, envio } = MINUTAS[tipo];
  return { label, descricao, base, nota, envio };
}
