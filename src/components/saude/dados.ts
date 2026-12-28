import { computeHealth, type HealthIssue } from "@/lib/health";
import type { Snapshot } from "@/lib/portfolio/snapshot";

/** As verificações da carteira. A página da Saúde e o número no Mais leem daqui. */
export function ocorrenciasDaCarteira(snap: Snapshot): HealthIssue[] {
  return computeHealth({
    properties: snap.ativos.map((a) => a.property),
    contracts: snap.ativos.flatMap((a) => a.contracts),
    owners: snap.ativos.flatMap((a) => a.titulares.map((t) => ({
      property_id: a.property.id, landlord_id: t.landlord.id, quota: t.quota,
    }))),
    arrears: snap.arrears.rows,
    orphanReceipts: snap.cobertura.recibosOrfaos,
    rendaObservada: snap.rendaObservadaPorContrato,
    today: snap.hoje,
  });
}

/** Erros e avisos pedem uma decisão; "info" é só uma ficha por completar. */
export function porResolver(ocorrencias: HealthIssue[]): number {
  return ocorrencias.filter((o) => o.severity !== "info").length;
}
