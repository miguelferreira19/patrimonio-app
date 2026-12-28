// Self-check de calendario.ts. Dados sintéticos.
import assert from "node:assert/strict";
import type { PrazoDoAno, TipoDePrazo } from "./agenda";
import { calendarioDaCarteira, calendarioVisivel, porData } from "./calendario";
import { chaveDaCartaDeRenda } from "./feito";
import type { Snapshot } from "./snapshot";

const estado = (kind: string, subject: string, dismissed_at: string | null) => ({ kind, subject, dismissed_at });
const correntes = [{ property: { id: "p", name: "Casa", matriz_article: null, address: null },
  activeContract: { id: "c1", tenant_name: "Ana", rent: 500 },
  rendaAtualizavel: { eligibleSince: "2026-05-10", suggestedRent: 512 } }];
const chave = chaveDaCartaDeRenda("c1", "2026-05-10");
const prazos = (hoje: string, insightState: unknown[] = []) => calendarioDaCarteira(
  { hoje, correntes, insightState } as unknown as Snapshot,
  { expenses: [], landlords: [], owners: [], properties: [] }).filter((p) => p.tipo === "renda");
assert.deepEqual(prazos("2026-12-28").map((p) => [p.id, p.dia, p.feito]), [[chave, "2026-12-28", false]], "a que já pode subir tem prazo hoje, uma só vez");
const marcada = [estado("prazo", chave, "2026-12-28T09:00:00Z")];
assert.equal(prazos("2027-02-15", marcada)[0].feito, true, "continua feita meses depois");

const p = (id: string, dia: string, tipo: TipoDePrazo, valor: number | null, o: Partial<PrazoDoAno> = {}): PrazoDoAno => ({
  id, dia, tipo, valor, titulo: `Título ${id}`, estimado: false, senhorio: null, feito: false,
  pagamento: tipo === "imi" || tipo === "aimi", ...o,
});
const imi = (s: string, valor: number | null, o: Partial<PrazoDoAno> = {}) =>
  p(`imi:2027:${s}:1`, "2027-05-31", "imi", valor, { estimado: true, ...o });
const carta = (s: string, dia = "2027-05-31") => p(`renda-${s}`, dia, "renda", 240);

// Três senhorios no mesmo dia: uma linha, soma ao cêntimo, sem depender da ordem.
const tres = [imi("a", 0.1), imi("b", 0.2), imi("c", 100)];
const [linha, ...resto] = porData(tres);
assert.equal(resto.length, 0);
assert.deepEqual([linha.titulo, linha.valor, linha.porSaber, linha.estimado, linha.feito, linha.feitos],
  ["IMI", 100.3, 0, true, false, 0]);
assert.deepEqual(porData([...tres].reverse()), [linha]);
// Um valor por saber, e todos por saber (o estimado do IMI sem valor não conta).
assert.deepEqual([porData([imi("a", 50), imi("b", null)])[0]].map((d) => [d.valor, d.porSaber]), [[50, 1]]);
const [semValores] = porData([imi("a", null), imi("b", null)]);
assert.deepEqual([semValores.valor, semValores.porSaber, semValores.estimado], [null, 2, false]);
// A entrega do IRS não é um pagamento: nada por saber.
const [entrega] = porData([p("irs:2027:entrega", "2027-06-30", "irs", null)]);
assert.deepEqual([entrega.titulo, entrega.valor, entrega.porSaber], ["Título irs:2027:entrega", null, 0]);
// Carta no mesmo dia de um IMI: mesma linha, fora do valor.
const [junta] = porData([carta("x"), imi("a", 80)]);
assert.deepEqual([junta.titulo, junta.valor, junta.prazos.length], ["IMI e enviar 1 carta de subida de renda", 80, 2]);
assert.equal(porData([carta("x"), carta("y"), carta("z")])[0].titulo, "Enviar 3 cartas de subida de renda");
assert.equal(porData([imi("a", 1), imi("b", 1), p("irs", "2027-05-31", "irs", null,
  { titulo: "IRS: pagamento", pagamento: true }), carta("x"), carta("y")])[0].titulo,
"IMI, IRS: pagamento e enviar 2 cartas de subida de renda");
// Feito parcial: título, valor e estimado só do que falta. Total: soma tudo.
const [parcial] = porData([imi("a", 30, { feito: true }), imi("b", 70)]);
assert.deepEqual([parcial.titulo, parcial.valor, parcial.feito, parcial.feitos], ["Título imi:2027:b:1", 70, false, 1]);
const [total] = porData([imi("a", 30, { feito: true }), imi("b", 70, { feito: true })]);
assert.deepEqual([total.titulo, total.valor, total.feito, total.feitos], ["IMI", 100, true, 2]);
// IMI feito, carta por fazer: não há valor nem nada por saber.
const [soCarta] = porData([imi("a", 30, { feito: true }), carta("x")]);
assert.deepEqual([soCarta.valor, soCarta.porSaber, soCarta.titulo], [null, 0, "Título renda-x"]);
// Próximo pagamento daqui a 5 meses, com cartas antes e uma carta no mesmo dia.
const v = calendarioVisivel([carta("cedo", "2027-01-20"), carta("x"), imi("a", 80),
  imi("feito", 5, { dia: "2027-02-28", feito: true }), p("irs:2027:entrega", "2027-03-31", "irs", null)], "2027-01-02");
assert.equal(v.proximo?.id, "renda-cedo");
assert.deepEqual([v.proximoPagamento?.dia, v.proximoPagamento?.titulo, v.proximoPagamento?.valor,
  v.proximoPagamento?.prazos.length], ["2027-05-31", "Título imi:2027:a:1", 80, 1]);
assert.equal(v.valor90Dias, 0);
// Viragem de ano e pagamento para lá dos 12 meses; o passado não conta.
const virada = calendarioVisivel([imi("velho", 9, { dia: "2026-11-30" }), imi("a", 80, { dia: "2028-05-31" })], "2026-12-28");
assert.equal(virada.proximo, null);
assert.equal(virada.proximoPagamento?.dia, "2028-05-31");
assert.equal(calendarioVisivel([imi("a", 80, { dia: "2027-01-05" })], "2026-12-28").valor90Dias, 80);
// Lista vazia.
assert.deepEqual(porData([]), []);
assert.equal(calendarioVisivel([], "2026-12-28").proximoPagamento, null);

console.log("calendario.check.ts: OK (cartas de subida, estado feito, uma linha por data)");
