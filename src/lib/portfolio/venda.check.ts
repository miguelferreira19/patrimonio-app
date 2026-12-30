// Self-check de venda.ts, com dados sintéticos.
import assert from "node:assert/strict";
import { ativo } from "./ativo-ensaio";
import { VARIACAO, VENDAS } from "./mercado-viseu";
import { valorPorInteiro } from "./valor";
import { pedidoDaLoja, pedidoDoTerreno, vendaDaCasa } from "./venda";

const viseu = { dicofre: "182341", matriz: "182341-U-10-A" };
const t2 = vendaDaCasa(ativo("1", viseu))!;
assert.deepEqual(t2.nivel, { baixo: 100 * VENDAS.usadas, alto: 100 * VENDAS.apartamentos });
assert.equal(t2.meio, 50 * (VENDAS.usadas + VENDAS.apartamentos));
assert.ok(t2.baixo === t2.meio * VARIACAO.baixo && t2.baixo < t2.nivel.baixo && t2.alto > t2.nivel.alto,
  "uma casa sozinha tem mais incerteza do que o total");
assert.equal(t2.confianca, "media");
assert.equal(valorPorInteiro(ativo("1", viseu))!.valor, t2.meio, "a app inteira usa o meio do mesmo intervalo");

const moradia = vendaDaCasa(ativo("2", { ...viseu, matriz: "182341-U-10" }))!;
assert.deepEqual([moradia.nivel.baixo, moradia.confianca], [100 * VENDAS.moradias, "baixa"]);
const fora = vendaDaCasa(ativo("3", { matriz: "1-U-1-M" }))!;
assert.deepEqual([fora.meio, fora.confianca], [150000, "baixa"], "fora de Viseu vale a mediana do concelho");
assert.equal(vendaDaCasa(ativo("4", { ...viseu, area: 200 }))!.confianca, "baixa");

assert.equal(vendaDaCasa(ativo("5", { ...viseu, typology: "Garagem" })), null);
assert.equal(vendaDaCasa(ativo("6", { ...viseu, matriz: "182341-R-4" })), null);
assert.equal(vendaDaCasa(ativo("7", { ...viseu, status: "vendido" })), null);
assert.equal(vendaDaCasa(ativo("8", { ...viseu, area: null })), null);

assert.ok(pedidoDaLoja(ativo("9", { ...viseu, typology: "Comércio" })));
assert.equal(pedidoDaLoja(ativo("10", { ...viseu, typology: "Serviços" })), null);
assert.equal(pedidoDaLoja(ativo("11", { typology: "Comércio" })), null, "só há anúncios de Viseu");

const terreno = (o: Parameters<typeof ativo>[1]) => pedidoDoTerreno(ativo("12", { ...viseu, matriz: "182341-R-4", ...o }));
assert.deepEqual(terreno({ terreno: 1000 }), { baixo: 5000, alto: 25000 });
assert.deepEqual(terreno({ terreno: 10000 }), { baixo: 25000, alto: 116000 }, "um terreno grande vale menos por m²");
assert.equal(terreno({}), null, "sem área não se inventa");
assert.equal(terreno({ terreno: 1000, dicofre: "181710" }), null);
assert.equal(terreno({ terreno: 1000, matriz: "182341-U-4" }), null);

console.log("venda.check.ts: OK (intervalo, confiança, lojas à parte)");
