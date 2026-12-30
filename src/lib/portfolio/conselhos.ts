// Conselhos: a lista da superfície `/analise` (V3, Fase F5, ver V3.md).
//
// DECISÃO DE ARQUITETURA: isto NÃO é a fila do Agora. `insights.ts` continua a ser o único
// dono do ritual mensal (`GERADORES`, `Grupo`, `GRUPO_LABEL`) e fica intocado — este
// módulo só reusa o TIPO `Insight` (a forma de uma decisão com preço em euros) para uma
// lista SEPARADA, mais estrutural e menos urgente, que vive na Projeção das Finanças.
//
// Módulo PURO: sem I/O, sem React, sem `new Date()` escondido — o relógio (`hoje`) entra
// por parâmetro dentro de `EntradaConselhos`, embora hoje nenhum gerador precise dele
// diretamente (todas as datas já vieram calculadas em `snap`/`projecao`/`resumo`).
//
// REGRA: nada de regra de negócio nova aqui além da agregação e da leitura dos motores que
// já existem (`renda.ts`, `futuro.ts`, `snapshot.ts`, `baratas.ts`, `dependencia.ts`).
//
// Saíram a 13/10/2026 (PLANO_CLAREZA.md 3.5) os conselhos que ordenavam património ao lado
// de rendimento: "rever a venda" (o VALOR da fração, 207 mil €, à frente de rendas de
// 3 mil €/ano), "capacidade de investimento" (o resultado projetado com outro nome) e
// "rever o yield". O rendimento face ao valor vive agora na Rentabilidade.

import { cartasPorFazer, porGanho, rendasBaratas } from "./baratas";
import { dependencia, LIMITE_DE_DEPENDENCIA } from "./dependencia";
import { nomeDaFracao } from "./predios";
import { fmtDate, fmtEur, fmtPct } from "../format";
import type { Insight } from "./insights";
import type { CapacidadeDeInvestimento, MesProjetado, ResumoDaProjecao } from "./futuro";
import type { Snapshot } from "./snapshot";

/** Limiar de materialidade: o mesmo valor e o mesmo princípio de `LIMIAR_ANUAL_EUR` em
 *  `insights.ts` (PLANO.md §2, princípio 5) — abaixo disto o sinal não se mostra sozinho. */
export const LIMIAR_CONSELHO_EUR = 250;

/** Um conselho é um `Insight` com um horizonte temporal: `agora` já é acionável hoje,
 *  `ano` é o que se resolve dentro do ano corrente, `estrutural` é o que muda o perfil da
 *  carteira e não tem prazo natural. Não reusa o
 *  `Grupo` do Agora (que responde a outra pergunta: "que tipo de ação é").*/
export type Conselho = Insight & { horizonte: "agora" | "ano" | "estrutural" };

export interface EntradaConselhos {
  snap: Snapshot;
  projecao: MesProjetado[];
  capacidade: CapacidadeDeInvestimento;
  resumo: ResumoDaProjecao;
  hoje: Date;
}

type GeradorConselho = (e: EntradaConselhos) => Conselho[];

const GERADORES: GeradorConselho[] = [
  // ---------- DISPONÍVEIS JÁ ----------

  // A MESMA conta do ecrã Concentração: renda contratada, com o mesmo limite.
  function concentracaoInquilino(e) {
    const top = dependencia(e.snap).inquilino[0];
    if (!top || top.quota <= LIMITE_DE_DEPENDENCIA.inquilino) return [];

    // Sem NIF o grupo é pelo nome e pode juntar homónimos.
    const porNome = top.chave.startsWith("nome:");
    return [
      {
        kind: "concentracao_inquilino",
        subject: top.chave,
        grupo: "risco",
        horizonte: "estrutural",
        titulo: `Reduzir a exposição a "${top.nome}"`,
        porque: `Pesa ${fmtPct(top.quota, 0)} da renda contratada.`,
        euros: top.renda * 12,
        unidade: "por_ano",
        confianca: porNome ? "estimado" : "medido",
        conta: `${fmtEur(top.renda)} por mês × 12.${porNome ? " Agrupado pelo nome, sem NIF: pode juntar homónimos." : ""}`,
        acoes: [{ label: "Ver concentração", href: "/financas?tab=concentracao" }],
      },
    ];
  },

  // As MESMAS cartas de "Rendas baratas", do Início e das Tarefas: um número, uma definição.
  function rendaParadaAgregada(e) {
    const { porFazer: cartas, mes: cartasMes } = cartasPorFazer(rendasBaratas(e.snap).cartas, e.snap.insightState);
    const n = cartas.length;
    if (n === 0) return [];

    const total = cartasMes * 12;
    const maiores = porGanho(cartas).slice(0, 3)
      .map((c) => `${c.inquilino} (${fmtEur((c.nova - c.renda) * 12)}/ano)`).join(", ");
    const porConfirmar = cartas.filter((c) => c.semRecibosDesde).length;
    return [
      {
        kind: "renda_parada",
        grupo: "poupar",
        horizonte: "ano",
        titulo: `Subir ${n} ${n === 1 ? "renda" : "rendas"} até ao máximo legal`,
        porque: `Maiores: ${maiores}${n > 3 ? `, e outras ${n - 3}` : ""}.`,
        euros: total,
        unidade: "por_ano",
        confianca: "estimado",
        conta: `Soma de (renda nova menos atual) × 12.${porConfirmar ? ` Sem recibos recentes em ${porConfirmar}: confirma a renda antes.` : ""}`,
        acoes: [{ label: "Ver rendas", href: "/financas?tab=baratas" }],
      },
    ];
  },

  function fimDeContrato(e) {
    const lista = e.snap.contratosATerminar;
    if (lista.length === 0) return [];

    const n = lista.length;
    const total = lista.reduce((acc, c) => acc + c.contract.rent * 12, 0);
    return [
      {
        kind: "fim_de_contrato",
        grupo: "risco",
        horizonte: "agora",
        titulo: `Decidir ${n} ${n === 1 ? "contrato que termina" : "contratos que terminam"} em breve`,
        porque:
          lista
            .slice(0, 3)
            .map((c) => `${c.property ? nomeDaFracao(c.property) : "fração"} (${fmtDate(c.contract.end_date)})`)
            .join(", ") + (n > 3 ? `, e outros ${n - 3}` : "") + ".",
        euros: total,
        unidade: "por_ano",
        confianca: "medido",
        conta: "Soma das rendas anuais destes contratos.",
        acoes: [{ label: "Ver contratos", href: "/contratos" }],
      },
    ];
  },

  function rendaAExpirar(e) {
    const { resumo, projecao } = e;
    if (resumo.quedaContratada <= 0) return [];

    const euros = resumo.quedaContratada * 12;
    return [
      {
        kind: "renda_a_expirar",
        grupo: "risco",
        horizonte: "ano",
        titulo: "Rever a renda que acaba sem contrato novo",
        porque: `Ao fim de ${projecao.length} meses há menos ${fmtEur(resumo.quedaContratada)} por mês contratados.`,
        euros,
        unidade: "por_ano",
        confianca: "estimado",
        conta: `${fmtEur(resumo.quedaContratada)}/mês × 12 = ${fmtEur(euros)}/ano.`,
        acoes: [{ label: "Ver contratos", href: "/contratos" }],
      },
    ];
  },

];

/**
 * Constrói a lista de conselhos da Projeção: corre todos os geradores, aplica o limiar
 * de materialidade e ordena por euros decrescente. Ao contrário de `construirFila` em
 * `insights.ts`, não há estado de adiar/dispensar aqui — os conselhos são estruturais, não
 * um ritual mensal com fila a esvaziar.
 */
export function construirConselhos(entrada: EntradaConselhos): Conselho[] {
  const todos = GERADORES.flatMap((g) => g(entrada));
  return todos.filter((c) => c.euros >= LIMIAR_CONSELHO_EUR).sort((a, b) => b.euros - a.euros);
}
