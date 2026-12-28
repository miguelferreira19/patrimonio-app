// Self-check de insights.ts. Corre com `npm run check`.
// ponytail: um só check, no que é não-trivial — o gate de materialidade, a separação dos
// valores assumidos e a ordem. Os geradores em si são leituras do snapshot já testado.
import assert from "node:assert/strict";
import { buildSnapshot } from "./snapshot";
import { LIMIAR_ANUAL_EUR, agrupar, construirFila } from "./insights";
import type { RawData } from "./load";
import type { Contract, Payment, Property } from "../types";

const TODAY = new Date(2026, 6, 20);

function prop(over: Partial<Property>): Property {
  return {
    id: "p", name: "Fração", address: null, postal_code: null, municipality: null, parish: null,
    dicofre: null, typology: "T2", area_m2: 64, vpt: 50_000, vpt_year: 2020,
    matriz_article: null, status: "arrendado", notes: null, ...over,
  };
}
function contr(over: Partial<Contract>): Contract {
  return {
    id: "c", property_id: "p", tenant_name: "Inquilino", tenant_nif: null, pf_contract_no: null,
    start_date: "2015-01-01", end_date: null, rent: 400, due_day: 1, status: "ativo",
    notes: null, ...over,
  };
}
function pays(id: string, de: string, ate: string, v: number): Payment[] {
  const out: Payment[] = [];
  let m = de;
  while (m <= ate) {
    out.push({ id: `${id}${m}`, contract_id: id, ref_month: m, amount: v,
      received_date: m, method: "transferencia", source: "recibo", notes: null });
    const y = +m.slice(0, 4), mm = +m.slice(5, 7);
    m = mm === 12 ? `${y + 1}-01-01` : `${y}-${String(mm + 1).padStart(2, "0")}-01`;
  }
  return out;
}

// c1 em dia; c2 parou em abril (2 meses); c3 parou em marco (3 meses).
const pagamentos: Payment[] = [
  ...pays("c1", "2024-01-01", "2026-06-01", 400),
  ...pays("c2", "2024-01-01", "2026-04-01", 250),
  ...pays("c3", "2024-01-01", "2026-03-01", 300),
];

const raw: RawData = {
  properties: [prop({ id: "p1", name: "Flores" }), prop({ id: "p2", name: "Sé" }), prop({ id: "p3", name: "Repeses" })],
  contracts: [
    contr({ id: "c1", property_id: "p1", rent: 400 }),
    contr({ id: "c2", property_id: "p2", rent: 250 }),
    contr({ id: "c3", property_id: "p3", rent: 300 }),
  ],
  owners: [
    { property_id: "p1", landlord_id: "L1", quota: 100 },
    { property_id: "p2", landlord_id: "L1", quota: 100 },
    { property_id: "p3", landlord_id: "L1", quota: 100 },
  ],
  landlords: [{ id: "L1", name: "António", nif: null, notes: null }],
  benchmarks: [],
  // c1 em dia até junho; c2 parou em abril -> 2 meses de atraso (500 EUR).
  payments: pagamentos,
  expenses: [],
  rentUpdates: [],
  coefficients: [],
  // os fixtures usam linhas completas, logo servem para os dois campos
  // sem retencao nos fixtures, logo os recibos valem o mesmo que os pagamentos
  receiptsRecentes: pagamentos,
  paymentsRecentes: pagamentos,
  historicoCarregado: true,
  receiptsThisMonth: [], // nenhum recibo de julho emitido
  orphanReceipts: 0,
  insightState: [],
};

const snap = buildSnapshot(raw, TODAY);
const fila = construirFila(snap);

// A — o gate de materialidade separa, não esconde. Desde a auditoria (ponto 16) o limiar só
// se aplica ao que é ANUAL e tem valor apurado: um `sem_valor` passa sempre, e uma dívida
// acumulada pequena fica na fila com a sua unidade à vista em vez de ser somada a poupanças.
{
  assert.ok(
    fila.itens.every((i) => i.unidade !== "por_ano" || i.euros >= LIMIAR_ANUAL_EUR),
    "nenhum item ANUAL na fila abaixo do limiar",
  );
  assert.ok(
    fila.itens.every((i) => i.unidade === "sem_valor" || i.euros > 0),
    "um item quantificado com 0 € nunca entra na fila",
  );
  assert.ok(
    !fila.itens.some((i) => i.unidade === "sem_valor" && i.euros > 0),
    "`sem_valor` não traz euros escondidos",
  );
  assert.ok(
    fila.residuais.euros > 0 || fila.residuais.n === 0,
    "a linha dos residuais nunca diz 'no total de 0 €'",
  );
  const todos = fila.itens.length + fila.residuais.n;
  assert.ok(todos > 0, "há sinais");
  assert.ok(fila.residuais.n >= 0);
}

// B — a fila NÃO se ordena por euros (AUDITORIA_CLAREZA.md, pontos 1 e 2). Ordenar valores
// de espécies diferentes punha uma poupança fiscal hipotética acima da obrigação do mês.
{
  assert.ok(
    fila.itens.every((i) => typeof i.unidade === "string"),
    "todo o insight declara a unidade do seu número",
  );
  // A obrigação que se repete todos os meses vem primeiro, valha ela o que valer.
  const primeiro = fila.esteMes[0];
  if (fila.esteMes.some((i) => i.kind === "recibo_por_emitir")) {
    assert.equal(primeiro?.kind, "recibo_por_emitir", "emitir os recibos é a primeira tarefa do mês");
  }
  // As duas listas são disjuntas e nenhuma apanha oportunidades.
  const nasDuas = fila.esteMes.filter((i) => fila.investigar.includes(i));
  assert.equal(nasDuas.length, 0, "um item não está nas duas listas");
  assert.ok(
    fila.investigar.every((i) => i.grupo !== "poupar"),
    "oportunidades não entram na lista de investigar",
  );
}

// C — os valores ASSUMIDOS não entram na linha de dinheiro do topo (risco C3 do PLANO.md:
// prometer euros que dependem de uma premissa não confirmada destrói a confiança de uma vez).
{
  // E os totais só somam `por_ano`: somar uma dívida acumulada com um mês de renda e uma
  // margem de erro dava um número que não é de coisa nenhuma (ponto 1 da auditoria).
  const anuais = fila.itens.filter((i) => i.unidade === "por_ano");
  assert.equal(
    fila.totalAssumido,
    anuais.filter((i) => i.confianca === "assumido").reduce((a, i) => a + i.euros, 0),
    "assumidos somados à parte, e só os anuais",
  );
  assert.equal(
    fila.total,
    anuais
      .filter((i) => i.confianca !== "assumido" && i.grupo !== "fazer")
      .reduce((a, i) => a + i.euros, 0),
    "total só com medido e estimado, anual, e sem as obrigações do mês",
  );
  const naoAnuais = fila.itens.filter((i) => i.unidade !== "por_ano");
  for (const i of naoAnuais) {
    assert.ok(
      !Number.isNaN(i.euros),
      `${i.kind} tem euros válidos apesar de não ser anual`,
    );
  }
}

// D — um gerador end-to-end: sem recibos emitidos, a checklist do mês vale a soma das rendas.
{
  const recibos = fila.itens.find((i) => i.kind === "recibo_por_emitir");
  assert.ok(recibos, "há item de recibos por emitir");
  assert.equal(recibos.euros, 400 + 250 + 300, "soma das rendas dos contratos ativos");
  assert.equal(recibos.grupo, "fazer");
  assert.ok(recibos.acoes.some((a) => a.externo), "leva ao Portal");
  assert.doesNotMatch(recibos.titulo, /valor do contrato/, "sem retenção, é o mesmo valor do Início");
  const retido = buildSnapshot({ ...raw, contracts: raw.contracts.map((c) => ({ ...c, rent: c.rent * 2 })) }, TODAY);
  assert.match(construirFila(retido).itens.find((i) => i.kind === "recibo_por_emitir")!.titulo, /, pelo valor do contrato$/);
}

// E — os atrasos vêm AGREGADOS num só item (risco C1 do PLANO.md: com os dados reais,
// um item por contrato dava 18 linhas e a fila deixava de priorizar nada). O detalhe
// contrato a contrato vive na lente Risco da Carteira (era /atrasos antes da Fase 3).
{
  const atrasos = fila.itens.filter((i) => i.kind === "atraso");
  assert.equal(atrasos.length, 1, "dois contratos em atraso, UM item na fila");
  // PLANO_CLAREZA.md 1.6: o valor é a DÍVIDA, o mesmo número do cartão do mês e da
  // Cobranças. Era a perda esperada, um terceiro número para a mesma pergunta.
  const divida = snap.arrears.rows
    .filter((r) => r.debt > 0 && r.severity !== "ritmo_proprio")
    .reduce((a, r) => a + r.debt, 0);
  assert.ok(divida > 0);
  assert.equal(atrasos[0].euros, divida, "o mesmo valor que o 'em atraso' do Hoje");
  assert.ok(atrasos[0].porque.includes("Repeses"), "nomeia os maiores");
  assert.ok(
    atrasos[0].acoes.some((a) => a.href === "/rendas"),
    "leva à lista de quem deve",
  );
}

// E2 — o teste de aceitação da Fase 2: a fila tem de caber num ecrã. Qualquer gerador que
// passe a emitir um item por entidade rebenta aqui antes de chegar a produção.
{
  assert.ok(fila.itens.length <= 8, `fila com ${fila.itens.length} itens, máximo 8`);
}

// F — todo o item tem ação e conta. Um item sem ação é informação, e informação não
// pertence à fila (PLANO.md §4, regra 3).
{
  for (const i of fila.itens) {
    assert.ok(i.acoes.length > 0, `${i.kind} tem pelo menos uma ação`);
    assert.ok(i.porque.length > 0, `${i.kind} explica o porquê`);
    assert.ok(i.titulo.length > 0, `${i.kind} tem título`);
  }
}

// G — agrupar não perde nem duplica itens.
{
  const grupos = agrupar(fila.itens);
  const total = grupos.reduce((a, g) => a + g.itens.length, 0);
  assert.equal(total, fila.itens.length, "agrupamento preserva a contagem");
}

// H — S3: adiar esconde, dispensar esconde, adiar com data passada NÃO esconde.
// A prova de que o estado filtra a fila sem apagar o facto: o gerador continua a correr,
// o item aparece em `silenciadas` com a mesma soma de euros.
{
  const alvo = fila.itens.find((i) => i.grupo !== "fazer" && i.confianca !== "assumido");
  assert.ok(alvo, "há pelo menos um item para silenciar");
  if (!alvo) throw new Error("sem alvo");
  const chave = { kind: alvo.kind, subject: alvo.subject ?? "" };

  const comAdiar = construirFila(
    buildSnapshot(
      { ...raw, insightState: [{ ...chave, snoozed_until: "2026-12-31", dismissed_at: null, note: null, updated_at: "" }] },
      TODAY,
    ),
  );
  assert.ok(
    !comAdiar.itens.some((i) => i.kind === alvo.kind),
    "item adiado sai da fila",
  );
  assert.equal(comAdiar.silenciadas.length, 1, "e aparece em silenciadas");
  // O total só soma `por_ano` (auditoria, ponto 1): silenciar um acumulado não o mexe, e é
  // isso que tem de acontecer. Um anual tem mesmo de o baixar.
  if (alvo.unidade === "por_ano") {
    assert.ok(comAdiar.total < fila.total, "silenciar um anual baixa o numero de topo");
  } else {
    assert.equal(comAdiar.total, fila.total, "silenciar um nao-anual nao mexe no numero de topo");
  }

  const comExpirado = construirFila(
    buildSnapshot(
      { ...raw, insightState: [{ ...chave, snoozed_until: "2020-01-01", dismissed_at: null, note: null, updated_at: "" }] },
      TODAY,
    ),
  );
  assert.ok(
    comExpirado.itens.some((i) => i.kind === alvo.kind),
    "adiamento expirado volta a mostrar o item",
  );

  const comDispensar = construirFila(
    buildSnapshot(
      { ...raw, insightState: [{ ...chave, snoozed_until: null, dismissed_at: "2026-07-01T00:00:00Z", note: null, updated_at: "" }] },
      TODAY,
    ),
  );
  assert.ok(
    !comDispensar.itens.some((i) => i.kind === alvo.kind),
    "item dispensado sai da fila",
  );
  assert.ok(comDispensar.silenciadas[0].dispensada, "e fica marcado como dispensado");
}

// I — fonte parada (2026-10-03). c3 deixou de ter recibos em março porque QUEM os emitia
// parou (o avô), não porque o inquilino deixou de pagar. Os recibos trazem o senhorio e a
// data de emissão; com isso c3 sai dos atrasos e da checklist do mês, e aparece UM aviso.
{
  const recibos = pagamentos.map((p) => ({
    ...p,
    landlord_id: p.contract_id === "c3" ? "AVO" : "L1",
    issue_date: p.ref_month.slice(0, 8) + "05",
  }));
  const s = buildSnapshot(
    { ...raw, landlords: [...raw.landlords, { id: "AVO", name: "Miguel", nif: null, notes: null }], receiptsRecentes: recibos },
    TODAY,
  );
  const f = construirFila(s);
  assert.equal(s.arrears.rows.find((r) => r.contractId === "c3")!.streak, 0, "c3 por importar, não em atraso");
  assert.equal(s.arrears.rows.find((r) => r.contractId === "c2")!.streak, 2, "c2 (fonte viva) continua apanhado");
  assert.ok(!s.recibosPorEmitir.some((r) => r.contract.id === "c3"), "fora da checklist do mês");
  const aviso = f.itens.find((i) => i.kind === "fonte_parada");
  assert.ok(aviso, "um aviso de fonte parada");
  assert.equal(aviso!.euros, 300 * 3, "abr, mai e jun (até à fronteira global), não até julho");
  assert.equal(aviso!.confianca, "assumido", "não soma ao número de topo");
  assert.deepEqual(s.cobertura.fontesParadas, [{ nome: "herança do avô", horizonte: "2026-03-01" }]);
  assert.equal(aviso!.titulo, "Herança do avô: sem recibos desde abril de 2026", "o mesmo nome e mês do Início");
  assert.equal(s.fronteiraComum, "2026-03-01");
}

// J. "Sem termo" é um prazo conhecido: não se pede para confirmar.
{
  const pedidos = (term_kind: Contract["term_kind"]) => construirFila(buildSnapshot(
    { ...raw, contracts: raw.contracts.map((c) => ({ ...c, term_kind })) }, TODAY)).itens.filter((i) => i.kind === "art72_prazo").length;
  assert.deepEqual([pedidos("desconhecido"), pedidos("sem_termo")], [1, 0]);
}

console.log("insights.check.ts: OK (A a J)");
