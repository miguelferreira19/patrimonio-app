// O CALENDÁRIO DA CARTEIRA. Módulo PURO: a única lista de prazos do Início, das Tarefas e do
// Calendário, já com o que está feito (`feito.ts`).

import { addMonthsKey, nomeProprio } from "../format";
import { aimiPorSenhorio, prazosDoAno, rendasDosAtivos, type PrazoDoAno } from "./agenda";
import { feitosDaCarteira } from "./feito";
import type { RawData } from "./load";
import { nomeDaFracao } from "./predios";
import type { Snapshot } from "./snapshot";

/** Os prazos deste ano e do próximo. */
export function calendarioDaCarteira(
  snap: Pick<Snapshot, "hoje" | "correntes" | "insightState">,
  raw: Pick<RawData, "expenses" | "landlords" | "owners" | "properties">,
): PrazoDoAno[] {
  const ano = Number(snap.hoje.slice(0, 4));
  const entrada = {
    hoje: snap.hoje, despesas: raw.expenses,
    senhorios: raw.landlords.map((l) => ({ ...l, name: nomeProprio(l.name) })), titulares: raw.owners,
    aimi: aimiPorSenhorio(raw.landlords, raw.owners, raw.properties)
      .map((a) => ({ ...a, senhorio: nomeProprio(a.senhorio) })),
    rendas: rendasDosAtivos(snap.correntes.map((a) => ({
      ...a, property: { ...a.property, name: nomeDaFracao(a.property) },
      activeContract: a.activeContract ? { ...a.activeContract, tenant_name: nomeProprio(a.activeContract.tenant_name) } : null,
    }))),
    feitos: new Set(feitosDaCarteira(snap.insightState).keys()),
  };
  return [...prazosDoAno({ ...entrada, ano }), ...prazosDoAno({ ...entrada, ano: ano + 1 })];
}

/** Os prazos de um mês, com as cartas de renda do mesmo dia juntas numa só entrada. */
export function juntarCartas(prazos: PrazoDoAno[]): PrazoDoAno[][] {
  const grupos = new Map<string, PrazoDoAno[]>();
  for (const p of prazos) {
    const chave = p.tipo === "renda" ? `renda|${p.dia}|${p.feito}` : p.id;
    grupos.set(chave, [...(grupos.get(chave) ?? []), p]);
  }
  return [...grupos.values()];
}

export const tituloDoGrupo = (g: PrazoDoAno[]) =>
  g.length === 1 ? g[0].titulo : `Enviar ${g.length} cartas de atualização de renda`;

export function calendarioVisivel(prazos: PrazoDoAno[], hoje: string) {
  const inicio = `${hoje.slice(0, 7)}-01`;
  const meses = Array.from({ length: 12 }, (_, i) => {
    const mes = addMonthsKey(inicio, i);
    return { mes, prazos: prazos.filter((p) => p.dia >= hoje && p.dia.startsWith(mes.slice(0, 7)))
      .sort((a, b) => a.dia.localeCompare(b.dia) || a.id.localeCompare(b.id)) };
  });
  const limite = new Date(`${hoje}T00:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + 90);
  const porFazer = meses.flatMap((m) => m.prazos).filter((p) => !p.feito);
  // O ganho de uma subida de renda não é dinheiro a pagar: fica fora da soma.
  const conhecidos = porFazer.filter((p) => p.tipo !== "renda" && p.dia <= limite.toISOString().slice(0, 10) && p.valor !== null);
  return {
    meses, proximo: porFazer[0] ?? null,
    tituloDoProximo: porFazer[0] ? tituloDoGrupo(juntarCartas(porFazer)[0]) : undefined,
    valor90Dias: conhecidos.reduce((s, p) => s + Math.round(p.valor! * 100), 0) / 100,
    incluiEstimativas: conhecidos.some((p) => p.estimado),
  };
}
