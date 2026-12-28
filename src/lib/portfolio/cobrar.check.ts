// Self-check de cobrar.ts. Dados sintéticos.
import assert from "node:assert/strict";
import { cobrancas } from "./cobrar";
import type { Snapshot } from "./snapshot";

const estado = (kind: string, subject: string, dismissed_at: string | null) => ({ kind, subject, dismissed_at });
const property = { id: "p", name: "Casa", matriz_article: null, address: null };
const contrato = { id: "c1", tenant_name: "Ana", tenant_nif: null, rent: 500 };

// Cobrança: gerar o lembrete tira o devedor da lista até a carta seguinte ser outra.
const cobrar = (streak: number, insightState: unknown[] = []) => cobrancas({ insightState,
  ativos: [{ property, activeContract: contrato }],
  arrears: { rows: [{ contractId: "c1", debt: 500 * streak, streak, severity: "atraso", lastPaidMonth: "2026-08-01",
    months24: Array.from({ length: streak }, (_, i) => ({ month: `2026-${String(9 + i).padStart(2, "0")}-01`, status: "falta" })) }] },
} as unknown as Snapshot)[0];
const lembrete = cobrar(2);
assert.equal(lembrete.tipo, "lembrete");
assert.equal(lembrete.feito, false);
const gerada = [estado("prazo", lembrete.cartas[0].chaveFeito, "2026-11-10T09:00:00Z")];
assert.equal(cobrar(2, gerada).feito, true);
assert.equal(cobrar(2, gerada).cartas[0].feitaEm, "2026-11-10");
assert.equal(cobrar(3, gerada).feito, false, "aos 3 meses falta a interpelação");

// Com 3+ meses, gerar a resolução também dá a interpelação por feita; a chave é a marcada.
const tres = cobrar(3);
assert.equal(tres.cartas[0].propertyId, "p");
assert.equal(tres.cartas[0].tipoFeito, "interpelacao");
const chaveDa = (tipo: string) => tres.cartas[0].chaveFeito.replace("carta-interpelacao-", `carta-${tipo}-`);
const comResolucao = cobrar(3, [estado("prazo", chaveDa("resolucao"), "2026-11-11T09:00:00Z")]);
assert.equal(comResolucao.feito, true);
assert.equal(comResolucao.cartas[0].chaveFeito, chaveDa("resolucao"));
assert.equal(comResolucao.cartas[0].tipoFeito, "resolucao");
assert.equal(comResolucao.tipo, "interpelacao", "a sugerida não muda");
assert.equal(cobrar(3, [estado("prazo", chaveDa("acordo"), "2026-11-11T09:00:00Z")]).feito, false, "o acordo não conta");
assert.equal(cobrar(2, [estado("prazo", chaveDa("resolucao").replace("interpelacao", "lembrete"), "2026-11-11T09:00:00Z")]).feito, false,
  "com menos de 3 meses a resolução não conta");

console.log("cobrar.check.ts: OK (uma linha por devedor, carta seguinte)");
