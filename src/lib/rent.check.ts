// Self-check de rent.ts. Corre com `npm run check`.
// Os casos A e B são os dois contratos REAIS que estavam errados na carteira em 2026-07-25;
// o C é o falso positivo que 19 contratos produziam e que não pode voltar a aparecer.
import assert from "node:assert/strict";
import { coeficientesEmVigor, comSubidasDosRecibos, desalinhamentoDaRenda, rendaObservada, ultimaSubidaDeRenda } from "./rent";

function meses(pares: Array<[string, number]>): Map<string, number> {
  return new Map(pares);
}

// A — 1825765 "Repeses First": renda mensal repartida em 2 recibos (175 + 156 = 331).
// O último mês só tinha a parcela de 175 emitida, e era isso que a renda passava a valer.
{
  const porMes = meses([
    ["2025-06-01", 331], ["2025-07-01", 331], ["2025-08-01", 331], ["2025-09-01", 331],
    ["2025-10-01", 331], ["2025-11-01", 331], ["2025-12-01", 331], ["2026-01-01", 331],
    ["2026-02-01", 331], ["2026-03-01", 331],
    ["2026-04-01", 175], // mês parcial: só uma das duas parcelas
  ]);
  const obs = rendaObservada(porMes);
  assert.equal(obs?.valor, 331, "a renda é o total que se repete, não o do último mês");
  assert.equal(obs?.vezes, 10);
  const d = desalinhamentoDaRenda(175, obs);
  assert.equal(d?.direcao, "baixa", "175 está BAIXA face aos 331 dos recibos");
  assert.equal(d?.diferenca, 156, "faltam 156 EUR/mês");
}

// B — 68665 "1PES": mesmo padrão, 290 repetido e último mês a 179.
{
  const porMes = meses([
    ["2025-09-01", 290], ["2025-10-01", 290], ["2025-11-01", 290], ["2025-12-01", 290],
    ["2026-01-01", 290], ["2026-02-01", 179],
  ]);
  assert.equal(rendaObservada(porMes)?.valor, 290);
  assert.equal(desalinhamentoDaRenda(179, rendaObservada(porMes))?.direcao, "baixa");
}

// C — atualização anual pelo coeficiente (~2%): NÃO é desalinhamento. Eram 19 dos 21
// "suspeitos" na carteira real, e tratá-los como erro tornaria o alerta inútil.
{
  const porMes = meses([
    ["2025-08-01", 311], ["2025-09-01", 311], ["2025-10-01", 311], ["2025-11-01", 311],
    ["2025-12-01", 311], ["2026-01-01", 317], ["2026-02-01", 317],
  ]);
  const obs = rendaObservada(porMes);
  // Entre valores que se repetem ganha o MAIS RECENTE (mesma regra do caso D), por isso a
  // renda observada acompanha a atualização em vez de ficar presa na antiga.
  assert.equal(obs?.valor, 317, "317 já se repete e é o mais recente");
  assert.equal(desalinhamentoDaRenda(317, obs), null, "renda alinhada: nenhum alerta");
  // E mesmo que a renda registada fosse ainda a antiga, 2% não chega para alertar.
  assert.equal(
    desalinhamentoDaRenda(311, { valor: 317, vezes: 5 }),
    null,
    "2% é o coeficiente anual, não um erro",
  );
}

// D — uma atualização já consolidada passa a ser a renda observada: entre valores que se
// repetem, ganha o mais RECENTE (senão a app ficava presa na renda antiga para sempre).
{
  const porMes = meses([
    ["2025-06-01", 300], ["2025-07-01", 300], ["2025-08-01", 300],
    ["2025-09-01", 350], ["2025-10-01", 350],
  ]);
  assert.equal(rendaObservada(porMes)?.valor, 350, "350 repete-se e é mais recente");
}

// E — sem repetições não se afirma nada: uma renda com um mês só de histórico não pode
// disparar um alerta de desalinhamento.
{
  const obs = rendaObservada(meses([["2026-04-01", 175]]));
  assert.equal(obs?.valor, 175);
  assert.equal(obs?.vezes, 1);
  assert.equal(desalinhamentoDaRenda(331, obs), null, "vezes < 3 não gera alerta");
}

// F — casos de fronteira.
{
  assert.equal(rendaObservada(new Map()), null);
  assert.equal(rendaObservada(meses([["2026-01-01", 0]])), null, "mês a zero não conta");
  assert.equal(rendaObservada(meses([["2026-01-01", 0.4]])), null, "cêntimos são ruído");
  assert.equal(desalinhamentoDaRenda(0, { valor: 300, vezes: 5 }), null, "renda 0 não compara");
  // Renda ALTA face aos recibos: é o caso da retenção na fonte se alguém comparar com
  // valores líquidos por erro, e também de uma renda inflacionada. A direção é reportada.
  assert.equal(desalinhamentoDaRenda(400, { valor: 300, vezes: 5 })?.direcao, "alta");
}

// G — a última subida lê-se dos recibos, sem se enganar com meses partidos ou a dobrar.
function serie(inicio: string, valores: number[]): Map<string, number> {
  const [a, m] = inicio.split("-").map(Number);
  return new Map(valores.map((v, i) => [new Date(Date.UTC(a, m - 1 + i, 1)).toISOString().slice(0, 10), v]));
}
const vezes = (n: number, v: number) => Array.from({ length: n }, () => v);
{
  const normal = ultimaSubidaDeRenda(serie("2024-02", [...vezes(12, 295), ...vezes(12, 301), ...vezes(7, 307)]));
  assert.deepEqual(normal, { mes: "2026-02-01", anterior: 301, nova: 307 });
  assert.equal(ultimaSubidaDeRenda(serie("2024-01", vezes(24, 430))), null, "nunca subiu");
  const dobro = ultimaSubidaDeRenda(serie("2024-01", [...vezes(9, 299), 400, ...vezes(2, 299), ...vezes(8, 305)]));
  assert.equal(dobro?.mes, "2025-01-01", "um mês de 400 não é uma subida");
  const partido = ultimaSubidaDeRenda(serie("2025-01", [...vezes(12, 290), 296, 179, ...vezes(5, 296), 283]));
  assert.equal(partido?.mes, "2026-01-01", "o mês partido não desloca a data da subida");
  const descida = ultimaSubidaDeRenda(serie("2024-01", [...vezes(6, 300), ...vezes(6, 283), ...vezes(6, 270)]));
  assert.equal(descida, null, "descer não é atualizar");
  assert.equal(ultimaSubidaDeRenda(serie("2025-02", [...vezes(12, 301), 309]))?.mes, "2026-02-01", "subida deste mês já conta");
  assert.equal(ultimaSubidaDeRenda(serie("2025-02", [...vezes(12, 20), ...vezes(6, 20.45)]))?.mes, "2026-02-01", "numa renda pequena a subida são cêntimos");
  assert.equal(ultimaSubidaDeRenda(serie("2025-02", [...vezes(12, 301), 602])), null, "dois recibos no último mês não contam");
}

// H — junta-se às registadas só quando é mais recente; a tabela não corrige a lei.
{
  const pagos = Array.from(serie("2025-02", [...vezes(12, 301), ...vezes(3, 307)]),
    ([ref_month, amount]) => ({ contract_id: "c", ref_month, amount }));
  assert.equal(comSubidasDosRecibos([], pagos, [{ id: "c", rent: 307 }])[0].effective_date, "2026-02-01");
  const manual = { id: "m", contract_id: "c", effective_date: "2026-03-01", old_rent: 301, new_rent: 307, reason: "coeficiente" as const };
  assert.deepEqual(comSubidasDosRecibos([manual], pagos, [{ id: "c", rent: 307 }]), [manual]);
  const empresa = comSubidasDosRecibos([], pagos, [{ id: "c", rent: 409.33 }])[0];
  assert.deepEqual([empresa.old_rent, empresa.new_rent], [401.33, 409.33], "a retenção de 25% volta a ilíquido");
  const coefs = coeficientesEmVigor([{ year: 2026, coefficient: 1.0216 }, { year: 2028, coefficient: 1.02 }]);
  assert.equal(coefs.find((c) => c.year === 2026)?.coefficient, 1.0224);
  assert.equal(coefs.at(-1)?.year, 2028);
}

console.log("rent.check.ts: OK (A, B, C, D, E, F, G, H)");
