// Self-check de antecipar.ts, com dados sintéticos.
import assert from "node:assert/strict";
import { lastMonthsKeys } from "../format";
import { sinais } from "./antecipar";
import type { Ativo, Snapshot } from "./snapshot";
import { buildSnapshot } from "./snapshot";
import type { RawData } from "./load";

const HOJE = "2026-12-21";
function ativo(id: string, o: { renda?: number; typology?: string; status?: string; fim?: string; antiga?: number; subida?: object } = {}): Ativo {
  const property = { id, name: `Casa ${id}`, matriz_article: `1-U-${id}`, address: null, municipality: "Xis",
    typology: o.typology ?? "T2", area_m2: 100, status: o.status ?? "vago" };
  const activeContract = o.renda ? { id: `c${id}`, rent: o.renda, tenant_name: `Pessoa ${id}`, tenant_nif: null,
    status: "ativo", end_date: o.fim ?? null } : null;
  return { property, activeContract, corrente: true, vazios: [], contracts: o.antiga ? [{ rent: o.antiga }] : [], titulares: [],
    mercado: { benchmarkRentM2: 7 }, rendaAtualizavel: o.subida ?? null } as unknown as Ativo;
}
const de = (correntes: Ativo[]) =>
  sinais({ hoje: HOJE, correntes, ativos: correntes, arrears: { rows: [] } } as unknown as Snapshot);
const porId = (lista: ReturnType<typeof de>, id: string) => lista.find((s) => s.id === id);
/** Doze casas iguais: nenhuma dependência passa o limite. */
const calmas = Array.from({ length: 12 }, (_, i) => ativo(`k${i}`, { renda: 100 }));

assert.deepEqual(de(calmas), [], "sem nada a vigiar");

const subida = (eligible: boolean, eligibleSince: string, effectiveFrom: string) =>
  ({ eligible, podeEnviarCarta: eligibleSince < "2027-03", eligibleSince, effectiveFrom, suggestedRent: 102 });
const s = de([...calmas,
  ativo("s1", { renda: 100, subida: subida(true, "2025-01-01", "2027-02-01") }),
  ativo("s2", { renda: 100, subida: subida(false, "2027-02-01", "2027-02-01") }),
  ativo("s3", { renda: 100, subida: subida(false, "2027-06-01", "2027-06-01") })]);
assert.equal(porId(s, "subir-ja")?.titulo, "1 renda pode subir já");
assert.equal(porId(s, "subir-ja")?.valor, 24);
assert.equal(porId(s, "subir-breve")?.titulo, "1 renda pode subir a partir de fevereiro", "junho fica longe demais");
assert.match(porId(s, "subir-breve")!.sub, /envia até 23 de dezembro/);
const tarde = de([...calmas, ativo("s4", { renda: 100, subida: subida(false, "2027-01-01", "2027-02-01") })]);
assert.match(porId(tarde, "subir-breve")!.sub, /envia já/);

const v = porId(de([...calmas, ativo("v1", { antiga: 400 }), ativo("v2"), ativo("g", { typology: "Garagem" }), ativo("u", { status: "outro" })]), "vazias")!;
assert.equal(v.titulo, "2 casas vazias", "a garagem e o uso próprio não contam");
assert.equal(v.valor, 1100, "400 da última renda e 700 da mediana");
assert.equal(v.sub, "Casa v1, Casa v2");

const fim = de([...calmas, ativo("f", { renda: 100, fim: "2027-03-31" })]);
assert.match(porId(fim, "fim-de-contrato")!.titulo, /31 de março/);
assert.equal(porId(de([...calmas, ativo("f", { renda: 100, fim: "2027-07-31" })]), "fim-de-contrato"), undefined);

const d = de([ativo("d", { renda: 900 }), ativo("e", { renda: 100 })]);
assert.equal(porId(d, "dependencia-predio")?.sub, "Casa d");
assert.match(porId(d, "dependencia-predio")!.titulo, /^90\s?% da renda vem de um só prédio$/);
assert.ok(porId(d, "dependencia-inquilino"));

// Dois meses em falta (outubro e novembro): o terceiro conta em janeiro.
function comPagosAte(ate: string, ateRui = "2026-12-01") {
  const contrato = { id: "c1", property_id: "p1", tenant_name: "ANA", tenant_nif: null, pf_contract_no: null,
    start_date: "2020-01-01", end_date: null, rent: 500, due_day: 1, status: "ativo", notes: null };
  const contratos = [contrato, { ...contrato, id: "c2", property_id: "p2", tenant_name: "RUI" },
    { ...contrato, id: "c3", property_id: "p3", tenant_name: "EVA" }];
  const pagos = contratos.flatMap((c) => lastMonthsKeys(13, "2026-12-01")
    .filter((m) => m <= (c.id === "c1" ? ate : c.id === "c2" ? ateRui : "2026-12-01"))
    .map((m) => ({ id: `${c.id}-${m}`, contract_id: c.id, ref_month: m, amount: 500, received_date: m,
      method: "transferencia", source: "recibo", notes: null })));
  const raw = { properties: ["p1", "p2", "p3"].map((id) => ({ id, name: id, status: "arrendado", typology: "T2" })),
    contracts: contratos, payments: pagos, paymentsRecentes: pagos, receiptsRecentes: [], receiptsThisMonth: [],
    landlords: [], owners: [], expenses: [], benchmarks: [], rentUpdates: [], coefficients: [], insightState: [],
    orphanReceipts: 0, historicoCarregado: true } as unknown as RawData;
  return sinais(buildSnapshot(raw, new Date(`${HOJE}T12:00:00Z`)));
}
assert.equal(comPagosAte("2026-09-01")[0].titulo, "Ana chega aos 3 meses em falta em janeiro");
assert.ok(!comPagosAte("2026-10-01").some((x) => x.id === "tres-meses"), "um mês não avisa");
const dois = comPagosAte("2026-09-01", "2026-09-01").filter((x) => x.id === "tres-meses");
assert.equal(dois.length, 1, "vários numa só linha");
assert.equal(dois[0].titulo, "2 inquilinos chegam aos 3 meses em falta em janeiro");
assert.equal(dois[0].href, "/rendas#em-atraso");

console.log("antecipar.check.ts: OK (três meses, subidas, vazias, fins de contrato, dependência)");
