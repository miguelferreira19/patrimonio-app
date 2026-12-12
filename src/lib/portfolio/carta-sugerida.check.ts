import assert from "node:assert/strict";
import { cartaSugerida } from "./carta-sugerida";

assert.equal(cartaSugerida(1), "lembrete");
assert.equal(cartaSugerida(2), "lembrete");
assert.equal(cartaSugerida(3), "interpelacao");
assert.equal(cartaSugerida(10), "interpelacao");
console.log("carta-sugerida.check.ts: OK (1 a 2 lembrete, 3 ou mais interpelação)");
