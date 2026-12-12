import assert from "node:assert/strict";
import {
  MINUTAS, minutaAcordo, textoCurto,
  type DividaDaCarta, type MinutaDados,
} from "./minutas";

const DADOS: MinutaDados = {
  senhorio: "Senhorio de ensaio", senhorioNif: "100000000", inquilino: "Arrendatário de ensaio",
  inquilinoNif: "200000000", morada: "Rua de Ensaio, 1", fracaoRef: "1.º esquerdo",
  contratoNo: "ENSAIO-1", inicio: "2020-02-01", renda: 500, hoje: "2026-11-13",
};
const DIVIDA: DividaDaCarta = {
  meses: [{ mes: "2026-10-01", valor: 500 }, { mes: "2026-09-01", valor: 500.03 }],
  total: 1000.03,
};

function valoresDasPrestacoes(paragrafos: string[]): number[] {
  return paragrafos.filter((p) => /^A prestação n\.º \d+,/.test(p)).map((p) => {
    const valor = /no valor de (.+?), vence/.exec(p)![1].replace(/[^\d,]/g, "").replace(",", ".");
    return Math.round(Number(valor) * 100);
  });
}

// A) O acerto fica na última prestação, incluindo datas no fim do mês.
{
  const plano = { divida: 1000, prestacoes: 3, primeira: "2027-01-31" };
  const acordo = minutaAcordo(DADOS, plano);
  const texto = acordo.paragrafos.join("\n");
  assert.deepEqual(valoresDasPrestacoes(acordo.paragrafos), [33333, 33333, 33334]);
  assert.equal(valoresDasPrestacoes(acordo.paragrafos).reduce((a, b) => a + b), 100000);
  assert.match(texto, /mil euros/);
  assert.match(texto, /vence em 31 de janeiro de 2027/);
  assert.match(texto, /vence em 28 de fevereiro de 2027/);
  assert.match(texto, /vence em 31 de março de 2027/);
  assert.match(texto, /acresce à renda corrente/);
  assert.match(texto, /vencimento imediato de todas as restantes, nos termos do artigo 781\.º/);
  assert.match(texto, /artigo 405\.º/);
  assert.equal(acordo.formato, "acordo");
  assert.equal(acordo.assinaturas.length, 2);
  assert.deepEqual(valoresDasPrestacoes(minutaAcordo(DADOS,
    { ...plano, prestacoes: 1 }).paragrafos), [100000]);
  assert.match(minutaAcordo(DADOS, { ...plano, primeira: "2028-01-31" }).paragrafos.join("\n"),
    /vence em 29 de fevereiro de 2028/);
  assert.deepEqual(valoresDasPrestacoes(minutaAcordo(DADOS,
    { ...plano, divida: 1000.01 }).paragrafos), [33333, 33333, 33335]);
  for (const prestacoes of [0, -1, 1.5, NaN, Infinity]) {
    assert.throws(() => minutaAcordo(DADOS, { ...plano, prestacoes }), /prestações/i);
  }
  for (const divida of [0, -1, NaN, Infinity, 0.001, 1000.001]) {
    assert.throws(() => minutaAcordo(DADOS, { ...plano, divida }), /dívida/i);
  }
  assert.throws(() => minutaAcordo(DADOS, { ...plano, primeira: "2027-02-30" }), /data/i);
}

// B) Cartas concretas discriminam a dívida por ordem e calculam os 20% ao cêntimo.
{
  const copia = JSON.stringify(DIVIDA);
  for (const tipo of ["lembrete", "interpelacao", "resolucao"] as const) {
    const m = MINUTAS[tipo].construir(DADOS, DIVIDA);
    const texto = m.paragrafos.join("\n");
    assert.ok(texto.indexOf("setembro de 2026") < texto.indexOf("outubro de 2026"), tipo);
    assert.match(texto, /mil euros e três cêntimos/);
    assert.doesNotMatch(texto, /—|undefined|NaN|null| {2}/);
    assert.equal(m.formato, "carta");
    assert.equal(m.registada, true);
  }
  assert.equal(JSON.stringify(DIVIDA), copia);
  const interpelacao = MINUTAS.interpelacao.construir(DADOS, DIVIDA).paragrafos.join("\n");
  assert.match(interpelacao, /200,01/);
  assert.match(interpelacao, /20%/);
  assert.match(interpelacao, /no prazo de 15 dias a contar da data desta carta/);
  assert.match(MINUTAS.interpelacao.nota, /aviso de receção/);
  // Sem dívida conhecida, os valores ficam em branco para preencher à mão.
  const emBranco = MINUTAS.lembrete.construir(DADOS).paragrafos.join("\n");
  assert.match(emBranco, /meses de _{10,}, no valor de _{10,}/);
}

// C) A mensagem curta mantém a ação e o total mesmo com doze meses e nomes longos.
{
  const divida: DividaDaCarta = {
    meses: Array.from({ length: 12 }, (_, i) => ({ mes: `2025-${String(i + 1).padStart(2, "0")}-01`, valor: 500 })),
    total: 6000,
  };
  const texto = textoCurto("lembrete",
    { ...DADOS, inquilino: "Nome ".repeat(150), fracaoRef: "Morada ".repeat(150) }, divida);
  assert.ok(texto.length <= 400);
  assert.match(texto, /6[\s.]?000,00/);
  assert.match(texto, /até 28 de novembro de 2026/);
  assert.doesNotMatch(texto, /—|!|undefined|NaN|null| {2}/);
}

console.log("minutas-cobranca.check: OK");
