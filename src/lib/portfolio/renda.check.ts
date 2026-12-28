// Self-check de renda.ts. Corre com `npm run check`.
import assert from "node:assert/strict";
import {
  acumuladoDoAno,
  anoContraAnterior,
  crescimento,
  serieAnual,
} from "./renda";
import type { Contract } from "../types";

function pagamento(contractId: string, refMonth: string, amount: number) {
  return { contract_id: contractId, ref_month: refMonth, amount };
}

// B — uma renda de 2027 já paga não faz de 2026 um ano completo.
{
  const contrato = { id: "c1", start_date: "2024-01-01", end_date: null, status: "ativo", rent: 100 } as unknown as Contract;
  const meses = (ano: number, n: number) => Array.from({ length: n }, (_, i) =>
    pagamento("c1", `${ano}-${String(i + 1).padStart(2, "0")}-01`, 100));
  const serie = serieAnual([...meses(2024, 12), ...meses(2025, 12), ...meses(2026, 12), ...meses(2027, 1)], [contrato], 2026);
  assert.deepEqual(serie.map((a) => [a.ano, a.parcial]), [[2024, false], [2025, false], [2026, true]]);
  assert.equal(crescimento(serie).porAno[2].variacao, null);
}

// C — ano corrente parcial NÃO entra no CAGR.
{
  const serie = [
    { ano: 2023, recebido: 10000, meses: 12, rendaMediaMensal: 833.33, parcial: false },
    { ano: 2024, recebido: 11000, meses: 12, rendaMediaMensal: 916.67, parcial: false },
    { ano: 2025, recebido: 12000, meses: 12, rendaMediaMensal: 1000, parcial: false },
    // 2026 só tem 6 meses de dados: entra na série mas não pode inflacionar o CAGR.
    { ano: 2026, recebido: 200000, meses: 6, rendaMediaMensal: 33333, parcial: true },
  ];
  const c = crescimento(serie);
  const esperado = Math.pow(12000 / 10000, 1 / 2) - 1;
  assert.ok(c.cagr !== null && Math.abs(c.cagr - esperado) < 1e-9, "CAGR só 2023 a 2025");
  assert.equal(c.porAno.length, 4, "porAno cobre a serie toda");
  // ...mas a variação de um ano parcial é null: era o "+888%" de 2015 contra os 5 meses
  // de 2014, e o "-35%" de um ano corrente a meio contra um ano fechado.
  assert.equal(c.porAno[3].variacao, null, "2026 parcial não tem variação");
  assert.ok(Math.abs(c.porAno[2].variacao! - 1 / 11) < 1e-9, "2025 contra 2024, os dois completos");
}

// D — carteira vazia devolve zeros/null em todas as funções, sem rebentar.
{
  const hoje = new Date(2026, 6, 15);
  const acumulado = acumuladoDoAno([], hoje);
  assert.equal(acumulado.length, 12, "12 pontos mesmo sem pagamentos");
  assert.ok(acumulado.every((p) => p.anoAnterior === 0), "ano anterior a zero");
  assert.ok(
    acumulado.filter((p) => p.esteAno !== null).every((p) => p.esteAno === 0),
    "meses decorridos a zero",
  );

  assert.deepEqual(serieAnual([], [], 2026), [], "sem pagamentos nao ha serie anual");
  const cr = crescimento([]);
  assert.equal(cr.cagr, null, "sem serie nao ha CAGR");
  assert.deepEqual(cr.porAno, []);

}

// E — acumuladoDoAno acumula mesmo (dezembro é a soma do ano inteiro) e mete null nos
// meses futuros do ano corrente.
{
  const payments = [
    pagamento("c1", "2026-01-01", 100),
    pagamento("c1", "2026-02-01", 100),
    pagamento("c1", "2026-03-01", 100),
    // 2025 (ano anterior) completo, para provar que essa série nunca fica a null.
    pagamento("c1", "2025-11-01", 50),
    pagamento("c1", "2025-12-01", 50),
  ];
  const hoje = new Date(2026, 2, 20); // 20 mar 2026: so jan/fev/mar ja decorreram
  const pontos = acumuladoDoAno(payments, hoje);
  assert.equal(pontos.length, 12);
  assert.equal(pontos[0].esteAno, 100, "janeiro acumula so janeiro");
  assert.equal(pontos[1].esteAno, 200, "fevereiro acumula jan+fev");
  assert.equal(pontos[2].esteAno, 300, "marco acumula jan+fev+mar");
  assert.equal(pontos[3].esteAno, null, "abril ainda nao decorreu no ano corrente");
  assert.equal(pontos[11].esteAno, null, "dezembro tambem fica a null, ainda nao chegou");
  // Ano anterior sempre completo: dezembro de 2025 e a soma do ano (so tem nov+dez=100).
  assert.equal(pontos[11].anoAnterior, 100, "ano anterior acumula ate dezembro, sempre");
  assert.equal(pontos[10].anoAnterior, 50, "novembro do ano anterior so tem o proprio mes");
}

// G — o ano corrente compara-se com o MESMO período do ano anterior, nunca com o ano todo.
{
  const pg = (m: string, v: number) => ({ contract_id: "c", ref_month: m, amount: v, received_date: m });
  const acum = acumuladoDoAno(
    [pg("2025-01-01", 100), pg("2025-02-01", 100), pg("2025-03-01", 100), pg("2025-12-01", 900),
     pg("2026-01-01", 110), pg("2026-02-01", 110)],
    new Date(2026, 9, 3),
  );
  const r = anoContraAnterior(acum, "2026-02-01")!;
  assert.equal(r.esteAno, 220);
  assert.equal(r.anoAnterior, 200, "jan+fev de 2025, não o ano inteiro");
  assert.ok(Math.abs(r.variacao! - 0.1) < 1e-9);
  assert.equal(anoContraAnterior(acum, "2026-11-01"), null, "mês ainda por vir");
  assert.equal(anoContraAnterior(acum, null), null);
}

console.log("renda.check.ts: OK (B, C, D, E, G)");
