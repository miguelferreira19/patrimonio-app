import { rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { nomeProprio } from "@/lib/format";
import { somarDias, type PrazoDoAno } from "@/lib/portfolio/agenda";
import { calendarioDaCarteira, juntarCartas, tituloDoGrupo } from "@/lib/portfolio/calendario";
import { ROTULO_DA_CARTA_SUGERIDA } from "@/lib/portfolio/carta-sugerida";
import { cobrancas } from "@/lib/portfolio/cobrar";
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
  return cobrancas(snap).filter((d) => !d.feito).map((d) => ({
    id: `carta:${d.chave}`, dia: snap.hoje, href: ficha(d.chave),
    titulo: `Enviar ${ROTULO_DA_CARTA_SUGERIDA[d.tipo]} a ${nomeProprio(d.nome)}`,
  }));
}

/** O mesmo calendário das Finanças, só com o que falta fazer. */
export function prazosDoInicio(snap: Snapshot, raw: RawData): PrazoDoAno[] {
  return calendarioDaCarteira(snap, raw).filter((p) => p.dia >= snap.hoje && !p.feito);
}

/** `todas`: a lista inteira para /tarefas (com a fila do admin). Sem isso, o resumo do
 *  Início: cartas sugeridas e prazos dos próximos 30 dias (um IMI de maio não é "a fazer"
 *  em dezembro), no máximo `LINHAS_NO_INICIO` linhas. */
export function tarefasDoInicio(
  snap: Snapshot, prazos: PrazoDoAno[], isAdmin: boolean, todas = false,
): TarefaDoInicio[] {
  const limite = somarDias(snap.hoje, 30);
  // As cartas de subida do mesmo dia são uma tarefa só. O ganho delas não é dinheiro a pagar.
  const calendario = juntarCartas(prazos).slice(0, 3).filter(([p]) => todas || p.dia <= limite).map((g) => ({
    id: g[0].id, titulo: tituloDoGrupo(g), dia: g[0].dia,
    ...(g[0].tipo === "renda" ? { href: "/financas?tab=baratas" }
      : { href: "/financas?tab=calendario", valor: g[0].valor, estimado: g[0].estimado }),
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
