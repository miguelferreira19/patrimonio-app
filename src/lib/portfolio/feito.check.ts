// Self-check de feito.ts. Dados sintéticos.
import assert from "node:assert/strict";
import { chaveDaCartaDeCobranca, feitosDaCarteira } from "./feito";

const estado = (kind: string, subject: string, dismissed_at: string | null) => ({ kind, subject, dismissed_at });
const feitos = feitosDaCarteira([estado("prazo", "a", "2026-12-20T10:00:00Z"), estado("prazo", "b", null), estado("controlo", "c", "2026-12-20")]);
assert.deepEqual([...feitos], [["a", "2026-12-20"]], "só kind prazo, com data");
const c = { contract: { id: "c1" }, ultimoPago: "2026-08-01" };
assert.notEqual(chaveDaCartaDeCobranca("lembrete", c), chaveDaCartaDeCobranca("interpelacao", c));

console.log("feito.check.ts: OK (estado único, chaves)");
