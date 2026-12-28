// OS PENDENTES DO MAIS (n.º 39). Módulo puro: cada número é o do próprio ecrã, nunca uma
// conta nova. Sem pendentes não há entrada, e a linha fica só com o nome.
import { prazosDoInicio, tarefasDoInicio } from "@/components/inicio/tarefas";
import { ocorrenciasDaCarteira, porResolver } from "@/components/saude/dados";
import { senhoriosSemMorada } from "@/components/senhorios/morada";
import { rendasBaratas } from "@/lib/portfolio/baratas";
import { cobrancas } from "@/lib/portfolio/cobrar";
import { contratosSemPrazo } from "@/lib/portfolio/contagens";
import { feitosDaCarteira } from "@/lib/portfolio/feito";
import type { RawData } from "@/lib/portfolio/load";
import type { Snapshot } from "@/lib/portfolio/snapshot";

export type Pendente = { n: number; unidade: string };
export type Pendentes = Partial<Record<string, Pendente>>;

function cartasPorEnviar(snap: Snapshot): number {
  const feitos = feitosDaCarteira(snap.insightState);
  return cobrancas(snap).filter((d) => !d.feito).length
    + rendasBaratas(snap).cartas.filter((c) => !feitos.has(c.chaveFeito)).length;
}

export function pendentesDoMais(
  snap: Snapshot, raw: RawData, admin: boolean, sinaisDoControlo: number,
): Pendentes {
  const contas: Array<[string, number, string]> = [
    ["/tarefas", tarefasDoInicio(snap, prazosDoInicio(snap, raw), admin, true).length, "por fazer"],
    ["/contratos", contratosSemPrazo(snap).total, "sem prazo"],
    ["/cartas", cartasPorEnviar(snap), "por enviar"],
    ...(admin ? [
      ["/controlo", sinaisDoControlo, "por ver"],
      ["/senhorios", senhoriosSemMorada(raw.landlords, raw.owners).length, "sem morada"],
      ["/saude", porResolver(ocorrenciasDaCarteira(snap)), "por resolver"],
    ] as Array<[string, number, string]> : []),
  ];
  return Object.fromEntries(contas.filter(([, n]) => n > 0).map(([href, n, unidade]) => [href, { n, unidade }]));
}
