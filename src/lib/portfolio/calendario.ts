// O CALENDÁRIO DA CARTEIRA. Módulo PURO: a única lista de prazos do Início, das Tarefas e do
// Calendário, já com o que está feito (`feito.ts`).

import { addMonthsKey, nomeProprio } from "../format";
import { aimiPorSenhorio, prazosDoAno, rendasDosAtivos, somarDias, type PrazoDoAno } from "./agenda";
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

export interface DataDoCalendario {
  dia: string; prazos: PrazoDoAno[]; titulo: string; valor: number | null;
  porSaber: number; estimado: boolean; feito: boolean; feitos: number;
}

const lista = new Intl.ListFormat("pt-PT");

/** Resume os prazos de um dia: sem nomes de pessoas quando são vários. */
function tituloDaData(prazos: PrazoDoAno[]): string {
  if (prazos.length === 1) return prazos[0].titulo;
  const cartas = prazos.filter((p) => p.tipo === "renda").length;
  const partes = [...new Set(prazos.filter((p) => p.tipo !== "renda")
    .map((p) => p.tipo === "imi" ? "IMI" : p.tipo === "aimi" ? "AIMI" : p.titulo))];
  if (cartas) partes.push(`${partes.length ? "enviar" : "Enviar"} ${cartas} ${cartas === 1 ? "carta" : "cartas"} de subida de renda`);
  return lista.format(partes);
}

function dataDoCalendario(dia: string, prazos: PrazoDoAno[]): DataDoCalendario {
  const feitos = prazos.filter((p) => p.feito).length;
  const feito = feitos === prazos.length;
  const contam = feito ? prazos : prazos.filter((p) => !p.feito);
  const pagamentos = contam.filter((p) => p.pagamento);
  const conhecidos = pagamentos.filter((p) => p.valor !== null);
  return {
    dia, prazos, titulo: tituloDaData(contam), feito, feitos,
    valor: conhecidos.length ? conhecidos.reduce((s, p) => s + Math.round(p.valor! * 100), 0) / 100 : null,
    porSaber: pagamentos.length - conhecidos.length,
    estimado: conhecidos.some((p) => p.estimado),
  };
}

/** Uma entrada por dia, por ordem de dia; dentro do dia, por id. */
export function porData(prazos: PrazoDoAno[]): DataDoCalendario[] {
  const dias = new Map<string, PrazoDoAno[]>();
  for (const p of [...prazos].sort((a, b) => a.dia.localeCompare(b.dia) || a.id.localeCompare(b.id))) {
    dias.set(p.dia, [...(dias.get(p.dia) ?? []), p]);
  }
  return [...dias].map(([dia, doDia]) => dataDoCalendario(dia, doDia));
}

export function calendarioVisivel(prazos: PrazoDoAno[], hoje: string) {
  const inicio = `${hoje.slice(0, 7)}-01`;
  const meses = Array.from({ length: 12 }, (_, i) => {
    const mes = addMonthsKey(inicio, i);
    return { mes, prazos: prazos.filter((p) => p.dia >= hoje && p.dia.startsWith(mes.slice(0, 7)))
      .sort((a, b) => a.dia.localeCompare(b.dia) || a.id.localeCompare(b.id)) };
  });
  const limite = somarDias(hoje, 90);
  const porFazer = meses.flatMap((m) => m.prazos).filter((p) => !p.feito);
  // Só o que é pagamento: o ganho de uma subida de renda não é dinheiro a pagar.
  const conhecidos = porFazer.filter((p) => p.pagamento && p.dia <= limite && p.valor !== null);
  return {
    meses, proximo: porFazer[0] ?? null,
    tituloDoProximo: porData(porFazer)[0]?.titulo,
    // Procura em todos os prazos: o próximo pagamento pode estar para lá dos 12 meses.
    proximoPagamento: porData(prazos.filter((p) => p.pagamento && !p.feito && p.dia >= hoje))[0] ?? null,
    valor90Dias: conhecidos.reduce((s, p) => s + Math.round(p.valor! * 100), 0) / 100,
    incluiEstimativas: conhecidos.some((p) => p.estimado),
  };
}
