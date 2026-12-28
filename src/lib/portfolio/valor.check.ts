// Self-check de valor.ts, com dados sintéticos.
import assert from "node:assert/strict";
import { ativo } from "./ativo-ensaio";
import { somarValores, valorDaFracao } from "./valor";

// A. Valor: habitação (e "T?") pelo mercado, o resto pelas Finanças, rústicos e vendidos fora.
assert.deepEqual(valorDaFracao(ativo("1", {})), { valor: 150000, fonte: "mercado" });
assert.equal(valorDaFracao(ativo("2", { typology: "T?" }))?.fonte, "mercado");
assert.deepEqual(valorDaFracao(ativo("3", { typology: "Garagem", vpt: 9000 })), { valor: 9000, fonte: "financas" });
assert.equal(valorDaFracao(ativo("4", { matriz: "1-R-4", vpt: 12 })), null);
assert.equal(valorDaFracao(ativo("5", { status: "vendido" })), null);
assert.equal(valorDaFracao(ativo("6", { quota: 10 }))?.valor, 15000, "uma quota pequena conta só a parte");
assert.equal(valorDaFracao(ativo("7", { quota: 90 }))?.valor, 150000, "uma quota por fechar conta por inteiro");
const total = somarValores([ativo("1", { renda: 500 }), ativo("3", { typology: "Garagem", vpt: 9000 }), ativo("8", { area: null })]);
assert.equal(total.valor, 159000);
assert.equal(total.semValor, 1);
assert.equal(total.rendimento, 6000 / 159000, "o rendimento é sobre o valor total: a garagem vazia conta");
assert.equal(total.rendimentoArrendadas, 0.04, "só das arrendadas");

console.log("valor.check.ts: OK (mercado, Finanças, rendimento)");
