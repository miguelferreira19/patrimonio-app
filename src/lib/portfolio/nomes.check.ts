// Self-check de nomes.ts. Dados sintéticos.
import assert from "node:assert/strict";
import { nomeCurtoDaPessoa, nomeCurtoDoPredio, nomesCurtosDasFracoes } from "./nomes";

assert.equal(nomeCurtoDoPredio("Rua das Flores, 68"), "Flores 68");
assert.equal(nomeCurtoDoPredio("Quinta do Galo, 3"), "Quinta do Galo 3");
assert.equal(nomeCurtoDaPessoa("MARIA JOSÉ DA SILVA COSTA"), "Maria Costa");
for (const n of ["Oficina Azul Norte, Lda", "Ana Reis e Rui Reis", "Ana Reis", "Rui Costa e Silva", "Azul Mais Norte S.A."])
  assert.equal(nomeCurtoDaPessoa(n), n, "fica inteiro");
assert.equal(nomeCurtoDaPessoa(null), "");

const f = (id: string, name: string, matriz_article: string | null, address: string | null) => ({ property: { id, name, matriz_article, address } });
const nomes = nomesCurtosDasFracoes([
  f("1", "1ESQ", "1-U-10-A", "RUA DAS FLORES Nº: 68"), f("2", "RCDIR", "1-U-10-B", "RUA DAS FLORES Nº: 68"),
  f("3", "1ESQ", "2-U-20-A", "AVENIDA DAS FLORES Nº: 68"), f("4", "RCESQ", "2-U-20-B", "AVENIDA DAS FLORES Nº: 68"),
  f("5", "LOJA AZUL", "3-U-30", "Rua do Sol Nº: 1"), f("8", "Casa", "4-U-40", "Rua do Rio Nº: 9"), f("6", "Garagem", null, null), f("7", "Garagem", null, null),
]);
assert.equal(nomes["2"], "Flores 68 · R/c Dto.");
assert.equal(nomes["1"], "Rua das Flores, 68 · 1.º Esq.", "em colisão, vai o completo");
assert.equal(nomes["8"], "Casa, Rio 9", "um nome genérico leva a rua");
assert.equal(nomes["5"], "Loja Azul", "o nome de Imóveis");
assert.equal(new Set(Object.values(nomes)).size, 8, "nunca há dois iguais");

console.log("nomes.check.ts: OK (prédio, pessoa, únicos)");
