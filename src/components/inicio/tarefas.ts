import { rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { nomeProprio } from "@/lib/format";
import { aimiPorSenhorio, prazosDoAno, proximosPrazos, somarDias, type PrazoDoAno } from "@/lib/portfolio/agenda";
import { cartaSugerida, ROTULO_DA_CARTA_SUGERIDA } from "@/lib/portfolio/carta-sugerida";
import { devedores } from "@/lib/portfolio/inquilinos";
import { construirFila, UNIDADE_LABEL } from "@/lib/portfolio/insights";
import type { RawData } from "@/lib/portfolio/load";
import type { Snapshot } from "@/lib/portfolio/snapshot";

export type TarefaDoInicio = {
  id: string; titulo: string; href: string; dia: string;
  valor?: number | null; estimado?: boolean; unidade?: string;
};
/** Linhas do "A fazer" no Início; o resto vai para /tarefas. */
export const LINHAS_NO_INICIO = 3;
const ficha = rotaDoInquilino;

function cartasSugeridas(snap: Snapshot): TarefaDoInicio[] {
  return devedores(snap).map((d) => ({
    id: `carta:${d.chave}`, dia: snap.hoje, href: ficha(d.chave),
    titulo: `Enviar ${ROTULO_DA_CARTA_SUGERIDA[cartaSugerida(Math.max(...d.contratos.map((c) => c.meses)))]} a ${nomeProprio(d.nome)}`,
  }));
}

export function prazosDoInicio(snap: Snapshot, raw: RawData): PrazoDoAno[] {
  const ano = Number(snap.hoje.slice(0, 4));
  return proximosPrazos([ano, ano + 1].flatMap((a) => prazosDoAno({
    ano: a, hoje: snap.hoje, despesas: raw.expenses, senhorios: raw.landlords,
    titulares: raw.owners, aimi: aimiPorSenhorio(raw.landlords, raw.owners, raw.properties),
    rendas: [], feitos: new Set(),
  })), snap.hoje, 3);
}

/** `todas`: a lista inteira para /tarefas (com a fila do admin). Sem isso, o resumo do
 *  Início: cartas sugeridas e prazos dos próximos 30 dias (um IMI de maio não é "a fazer"
 *  em dezembro), no máximo `LINHAS_NO_INICIO` linhas. */
export function tarefasDoInicio(
  snap: Snapshot, prazos: PrazoDoAno[], isAdmin: boolean, todas = false,
): TarefaDoInicio[] {
  const limite = somarDias(snap.hoje, 30);
  const calendario = proximosPrazos(prazos, snap.hoje, 3).filter((p) => todas || p.dia <= limite).map((p) => ({
    id: p.id, titulo: p.senhorio ? p.titulo.replace(p.senhorio, nomeProprio(p.senhorio)) : p.titulo,
    href: "/financas?tab=calendario", dia: p.dia, valor: p.valor, estimado: p.estimado,
  }));
  const cartas = cartasSugeridas(snap);
  if (todas) {
    const fila = isAdmin ? construirFila(snap).itens.filter((i) => i.grupo !== "poupar" && i.kind !== "atraso")
      .map((i) => ({ id: `${i.kind}:${i.subject ?? ""}`, titulo: i.titulo,
        href: i.acoes[0]?.href ?? "/tarefas", dia: snap.hoje,
        valor: i.unidade === "sem_valor" ? null : i.euros, unidade: UNIDADE_LABEL[i.unidade],
        estimado: i.confianca !== "medido" })) : [];
    return [...cartas, ...calendario, ...fila];
  }
  const visiveis = cartas.length <= LINHAS_NO_INICIO ? cartas : [...cartas.slice(0, LINHAS_NO_INICIO - 1), {
    id: "mais-cartas", titulo: `Mais ${cartas.length - (LINHAS_NO_INICIO - 1)} cartas por enviar`,
    href: "/cartas", dia: snap.hoje,
  }];
  return [...visiveis, ...calendario].slice(0, LINHAS_NO_INICIO);
}
