// Self-check de valor.ts, com dados sintéticos.
import assert from "node:assert/strict";
import { ativo } from "./ativo-ensaio";
import { somarValores, valorDaCarteira, valorDaFracao, vendaDaCarteira } from "./valor";

// A. Valor: habitação (e "T?") pelo mercado, o resto pelas Finanças, rústicos e vendidos fora.
assert.deepEqual(valorDaFracao(ativo("1", {})), { valor: 150000, fonte: "mercado" });
assert.equal(valorDaFracao(ativo("2", { typology: "T?" }))?.fonte, "mercado");
assert.deepEqual(valorDaFracao(ativo("3", { typology: "Garagem", vpt: 9000 })), { valor: 9000, fonte: "financas" });
assert.equal(valorDaFracao(ativo("4", { matriz: "1-R-4", vpt: 12 })), null);
assert.equal(valorDaFracao(ativo("5", { status: "vendido" })), null);
assert.equal(valorDaFracao(ativo("6", { quota: 10 }))?.valor, 15000, "uma quota pequena conta só a parte");
assert.equal(valorDaFracao(ativo("7", { quota: 90 }))?.valor, 150000, "uma quota por fechar conta por inteiro");
const garagem = ativo("3", { typology: "Garagem", vpt: 9000 });
const total = somarValores([ativo("1", { renda: 500 }), ativo("2", {}), garagem, ativo("8", { area: null })]);
assert.equal(total.valor, 300000, "a garagem fica fora do total das casas");
assert.equal(total.foraDoTotal, 9000);
assert.equal(total.comValor, 2);
assert.equal(total.semValor, 1);
assert.equal(total.rendimento, 6000 / 300000, "a casa vazia pesa no rendimento");
assert.equal(total.rendimentoArrendadas, 0.04, "só das arrendadas");
const soGaragem = somarValores([garagem]);
assert.deepEqual([soGaragem.valor, soGaragem.fonte, soGaragem.foraDoTotal], [9000, "financas", 0]);

// B. A carteira para vender: o total bate com o "vale cerca de" e o resto fica de fora.
const carteira = { ativos: [ativo("1", { renda: 500, dicofre: "182341", matriz: "1-U-1-A" }), ativo("2", { quota: 10 }), garagem,
  ativo("9", { typology: "Loja", dicofre: "182341", vpt: 40000 }), ativo("4", { matriz: "1-R-4", dicofre: "182341" }), ativo("8", { area: null }), ativo("5", { status: "vendido" })] };
const v = vendaDaCarteira(carteira);
assert.deepEqual([v.casas.length, v.lojas.length, v.outros.n, v.outros.valor, v.terrenos.length, v.terrenosSemArea, v.semDados], [2, 1, 1, 9000, 0, 1, 1]);
assert.ok(Math.abs((v.total.baixo + v.total.alto) / 2 - valorDaCarteira(carteira).valor) < 0.01, "o meio do total é o valor que a app mostra");
assert.deepEqual(v.rendas, { hoje: 500, mercado: 700, n: 1 });
assert.equal(v.casas[1].venda.meio, 15000, "uma quota pequena conta só a parte");

const comArea = vendaDaCarteira({ ativos: [ativo("6", { matriz: "1-R-6", dicofre: "182341", terreno: 1000 })] });
assert.deepEqual([comArea.terrenos.length, comArea.terrenosSemArea, comArea.total.alto], [1, 0, 0], "com área, o terreno tem preço mas fica fora do total");

console.log("valor.check.ts: OK (mercado, Finanças, rendimento)");
