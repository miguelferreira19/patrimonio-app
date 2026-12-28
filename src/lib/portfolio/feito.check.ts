// Self-check de feito.ts e do calendário partilhado. Dados sintéticos.
import assert from "node:assert/strict";
import { calendarioDaCarteira } from "./calendario";
import { cobrancas } from "./cobrar";
import { chaveDaCartaDeRenda, feitosDaCarteira } from "./feito";
import type { Snapshot } from "./snapshot";

const estado = (kind: string, subject: string, dismissed_at: string | null) => ({ kind, subject, dismissed_at });
const feitos = feitosDaCarteira([estado("prazo", "a", "2026-12-20T10:00:00Z"), estado("prazo", "b", null), estado("controlo", "c", "2026-12-20")]);
assert.deepEqual([...feitos], [["a", "2026-12-20"]], "só kind prazo, com data");

const correntes = [{ property: { id: "p", name: "Casa", matriz_article: null, address: null },
  activeContract: { id: "c1", tenant_name: "Ana", rent: 500 },
  rendaAtualizavel: { eligibleSince: "2026-05-10", suggestedRent: 512 } }];
const chave = chaveDaCartaDeRenda("c1", "2026-05-10");
const prazos = (hoje: string, insightState: unknown[] = []) => calendarioDaCarteira(
  { hoje, correntes, insightState } as unknown as Snapshot,
  { expenses: [], landlords: [], owners: [], properties: [] }).filter((p) => p.tipo === "renda");
assert.deepEqual(prazos("2026-12-28").map((p) => [p.id, p.dia, p.feito]), [[chave, "2026-12-28", false]], "a que já pode subir tem prazo hoje, uma só vez");
const marcada = [estado("prazo", chave, "2026-12-28T09:00:00Z")];
assert.equal(prazos("2027-02-15", marcada)[0].feito, true, "continua feita meses depois");

// Cobrança: gerar o lembrete tira o devedor da lista até a carta seguinte ser outra.
const cobrar = (streak: number, insightState: unknown[] = []) => cobrancas({ insightState,
  ativos: [{ property: correntes[0].property, activeContract: { ...correntes[0].activeContract, tenant_nif: null } }],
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

console.log("feito.check.ts: OK (estado único, chaves estáveis, calendário)");
