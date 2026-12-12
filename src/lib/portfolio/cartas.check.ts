import assert from "node:assert/strict";
import { dividaDaCarta, planoDoAcordo, sugestaoDeCarta } from "./cartas";
import type { ContratoEmAtraso } from "./inquilinos";

// Sugestão: só os meses em atraso mandam.
assert.deepEqual(sugestaoDeCarta(0), { proxima: null, opcoes: [], motivo: "Sem rendas em atraso." });
assert.deepEqual(sugestaoDeCarta(NaN).opcoes, []);
for (const meses of [1, 2]) {
  assert.equal(sugestaoDeCarta(meses).proxima, "lembrete");
  assert.deepEqual(sugestaoDeCarta(meses).opcoes, ["lembrete"], "sem resolução com menos de três meses");
}
for (const meses of [3, 4, 12]) {
  assert.equal(sugestaoDeCarta(meses).proxima, "interpelacao");
  assert.deepEqual(sugestaoDeCarta(meses).opcoes, ["interpelacao", "resolucao"]);
}

const atraso = { desde: "2026-08-01", meses: 3, divida: 1000 } as ContratoEmAtraso;
assert.deepEqual(dividaDaCarta(atraso), { total: 1000, meses: [
  { mes: "2026-08-01", valor: 333.33 }, { mes: "2026-09-01", valor: 333.33 },
  { mes: "2026-10-01", valor: 333.34 },
] });
assert.deepEqual(dividaDaCarta(undefined), { total: 0, meses: [] });
assert.equal(dividaDaCarta({ ...atraso, meses: 1, divida: 450.15 }).meses[0].valor, 450.15);
assert.deepEqual(planoDoAcordo({}, "2026-11-13"), { prestacoes: 3, primeira: "2026-11-13" });
assert.deepEqual(planoDoAcordo({ prestacoes: "24", primeira: "2026-12-31" }, "2026-11-13"),
  { prestacoes: 24, primeira: "2026-12-31" });
for (const prestacoes of ["0", "25", "1.5", "abc"]) {
  assert.throws(() => planoDoAcordo({ prestacoes }, "2026-11-13"), /prestações/);
}
assert.throws(() => planoDoAcordo({ primeira: "2026-02-30" }, "2026-11-13"), /data/i);
console.log("cartas.check.ts: OK (sugestão por meses, dívida e plano)");
