import { atrasoDeEmissao, sinais } from "@/lib/controlo";
import { getSnapshotComRaw } from "@/lib/portfolio";
import type { Observacao } from "@/lib/controlo";
import { contextoDoControlo } from "./modelo";

export async function carregarControlo(observacoes: Observacao[]) {
  const { snap, raw } = await getSnapshotComRaw();
  const contexto = contextoDoControlo(raw.contracts, raw.rentUpdates, snap.hoje);
  return { sinais: sinais(observacoes, contexto), emissao: atrasoDeEmissao(observacoes),
    contratos: raw.contracts, estados: raw.insightState };
}
