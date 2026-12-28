// Self-check de dependencia.ts, com dados sintéticos.
import assert from "node:assert/strict";
import { ativo } from "./ativo-ensaio";
import { dependencia } from "./dependencia";

// Dependência: renda contratada, por eixo, e a quota em falta à vista.
const d = dependencia({ correntes: [ativo("1", { renda: 300, inquilino: "Zé" }), ativo("2", { renda: 100, inquilino: "ZE", concelho: "XIS", quota: 50 }), ativo("4", {})] });
assert.equal(d.total, 400);
assert.equal(d.inquilino.length, 1, "o mesmo nome com e sem acento é o mesmo inquilino");
assert.equal(d.predio[0].quota, 0.75);
assert.equal(d.concelho.length, 1);
assert.deepEqual(d.titular.map((t) => t.renda), [350, 50]);
assert.equal(d.titular[1].nome, "Quota por registar");

console.log("dependencia.check.ts: OK");
