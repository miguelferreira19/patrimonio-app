// Self-check de anuncios.ts, com dados sintéticos.
import assert from "node:assert/strict";
import { AMOSTRA_MINIMA, melhorGrupo, precoPedido, type GrupoDeAnuncios } from "./anuncios";

const casa = { municipality: "Xís", parish: "Zona Um", typology: "T2", area_m2: 80 };
const g = (zona: string | null, tipologia: string | null, amostra: number, mais: Partial<GrupoDeAnuncios> = {}) =>
  ({ negocio: "arrendamento", concelho: "XIS", zona, tipologia, medianaM2: 7, amostra, recolhidoEm: "2026-12-01", fonte: "f", ...mais }) as GrupoDeAnuncios;
const escolhido = (grupos: GrupoDeAnuncios[]) => melhorGrupo(casa, "arrendamento", grupos)?.grupo;

const todos = [g(null, null, 50), g(null, "T2", 40), g("zona um", null, 30), g("ZONA UM", "t2", 20)];
assert.equal(escolhido(todos), todos[3], "zona e tipologia");
assert.equal(escolhido(todos.slice(0, 3)), todos[2], "zona antes de concelho e tipologia");
assert.equal(escolhido(todos.slice(0, 2)), todos[1]);
assert.equal(AMOSTRA_MINIMA, 10);
assert.equal(escolhido([g("Zona Um", "T2", 9), g(null, null, 10)])?.zona, null, "amostra pequena cede ao concelho");
const poucos = melhorGrupo(casa, "arrendamento", [g("Zona Um", "T2", 3), g(null, null, 8), g(null, "T2", 8)]);
assert.equal(poucos?.suficiente, false);
assert.equal(poucos?.grupo.tipologia, "T2", "maior amostra; em empate, o mais específico");
for (const outro of [g(null, "T3", 99), g("Zona Dois", null, 99), g(null, null, 99, { concelho: "Ípsilon" }),
  g(null, null, 99, { negocio: "venda" })]) assert.equal(melhorGrupo(casa, "arrendamento", [outro]), null);
assert.equal(melhorGrupo({ ...casa, parish: null }, "arrendamento", [g("Zona Um", null, 20)]), null);
assert.equal(melhorGrupo(casa, "arrendamento", []), null);

assert.deepEqual(precoPedido(casa, "arrendamento", todos),
  { valor: 560, etiqueta: "preço pedido, 20 anúncios em ZONA UM", suficiente: true });
assert.equal(precoPedido(casa, "arrendamento", [g(null, null, 1)])?.etiqueta, "preço pedido, 1 anúncio em XIS, amostra pequena");
assert.equal(precoPedido({ ...casa, area_m2: null }, "arrendamento", todos), null);

console.log("anuncios.check.ts: OK (grupo mais específico, amostra pequena, etiqueta)");
