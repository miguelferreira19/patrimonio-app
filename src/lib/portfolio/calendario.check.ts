// Self-check de calendario.ts. Dados sintéticos.
import assert from "node:assert/strict";
import { calendarioDaCarteira } from "./calendario";
import { chaveDaCartaDeRenda } from "./feito";
import type { Snapshot } from "./snapshot";

const estado = (kind: string, subject: string, dismissed_at: string | null) => ({ kind, subject, dismissed_at });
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

console.log("calendario.check.ts: OK (cartas de subida, estado feito)");
