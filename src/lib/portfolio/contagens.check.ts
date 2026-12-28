// Self-check de contagens.ts. Dados sintéticos.
import assert from "node:assert/strict";
import { contratosSemPrazo } from "./contagens";
import type { Snapshot } from "./snapshot";

const a = (id: string, typology: string, start_date: string, o: object = {}) => ({ property: { id, typology },
  activeContract: { id, property_id: id, rent: 500, start_date, term_kind: "desconhecido", expected_end_date: null, ...o } });
const snap = { hoje: "2026-12-28", correntes: [a("antigo", "T2", "2015-01-01"), a("novo", "T2", "2026-01-01"), a("loja", "Loja", "2010-01-01"),
  a("certo", "T2", "2015-01-01", { term_kind: "prazo_certo", expected_end_date: "2030-01-01" }),
  a("semtermo", "T2", "2015-01-01", { term_kind: "sem_termo" }), { property: { id: "vaga", typology: "T1" }, activeContract: null }] };
assert.deepEqual(contratosSemPrazo(snap as unknown as Snapshot), { total: 3, habitacao: 2, longos: 1 });

console.log("contagens.check.ts: OK (sem prazo)");
