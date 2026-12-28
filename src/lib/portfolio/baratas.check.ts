// Self-check de baratas.ts, com dados sintéticos.
import assert from "node:assert/strict";
import { ativo } from "./ativo-ensaio";
import { porGanho, rendasBaratas, type SubidaPossivel } from "./baratas";

// Baratas: 20% abaixo da mediana (700 €), ou menos de 2% do VPT; coeficiente à parte.
const b = rendasBaratas({ correntes: [ativo("1", { renda: 300, subir: 306 }), ativo("2", { renda: 600 }), ativo("3", { typology: "Loja", vpt: 100000, renda: 50 }), ativo("4", {})] });
assert.deepEqual(b.baratas.map((x) => x.id), ["1", "3"]);
assert.equal(Math.round(b.diferencaMes), 400, "a loja não entra na diferença de mercado");
assert.equal(b.cartasMes, 6);
assert.equal(b.comparadas, 2);
const breve = rendasBaratas({ correntes: [ativo("1", { renda: 300, breve: "2027-02-01" }), ativo("2", { renda: 300, breve: "2027-06-01" })] });
assert.deepEqual(breve.breve.map((x) => x.contratoId), ["c1"], "só as que já podem levar carta");
const parada = rendasBaratas({ correntes: [ativo("1", { renda: 300, subir: 306 })], fonteDoContrato: { c1: "h" },
  fontes: [{ parada: true, landlord: { id: "h" }, horizonte: "2026-07-01" }] as never });
assert.equal(parada.subir[0].semRecibosDesde, "2026-08-01", "fonte parada: é preciso confirmar a renda");
assert.equal(b.subir[0].semRecibosDesde, null);
assert.deepEqual(breve.cartas.map((x) => [x.contratoId, x.enviarAte]), [["c1", "2026-12-23"]], "40 dias antes do dia 1");
assert.equal(b.cartas.length, 1);
assert.equal(b.cartas[0].enviarAte, null, "já pode subir: a carta sai já");
const deve = rendasBaratas({ correntes: [ativo("1", { renda: 300, subir: 306 })],
  arrears: { rows: [{ contractId: "c1", debt: 300, severity: "atencao" }] } as never });
assert.equal(deve.cartas[0].emAtraso, true, "quem deve fica assinalado");
assert.equal(b.cartas[0].emAtraso, false);
assert.equal(breve.cartasMes, 9699, "o total por mês conta todas as cartas que podem sair");
const g = (nome: string, renda: number, nova: number, enviarAte: string | null) => ({ nome, renda, nova, enviarAte }) as SubidaPossivel;
// 307,55-300 e 17,55-10 só diferem no ruído da vírgula flutuante: é empate.
const soltas = [g("Casa 10", 10, 17.55, "2027-01-01"), g("Casa 2", 300, 307.55, "2027-01-01"), g("Z", 300, 307.55, null), g("A", 100, 120, "2027-01-01")];
assert.deepEqual(porGanho(soltas).map((x) => x.nome), ["A", "Z", "Casa 2", "Casa 10"], "ganho, depois prazo (já primeiro), depois nome");
assert.equal(soltas[0].nome, "Casa 10", "não mexe na lista original");
// 100 €/mês por 90 000 € são 1,3% ao ano: a quota pequena não pode mudar a percentagem.
const quotaPequena = rendasBaratas({ correntes: [ativo("9", { typology: "Garagem", vpt: 90000, renda: 100, quota: 10 })] });
assert.equal(quotaPequena.baratas.length, 1, "renda por inteiro compara-se com o valor por inteiro");

console.log("baratas.check.ts: OK (baratas, cartas que podem sair)");
