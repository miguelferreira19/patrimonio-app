// Ensaio comum aos checks de ecrã: carrega .ts/.tsx, simula sessão e carteira sintética.
// Uso: const E = require("../ensaio.cjs"); E.contexto = E.ensaio(true); require(página).
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");

const original = Module._load;
const raiz = process.cwd();
const E = { contexto: undefined, ensaio };
module.exports = E;
Module._load = function (nome, parent, main) {
  if (nome === "@/components/graficos/barras-mes") return { BarrasMes: () => null };
  if (nome === "next/link") return ({ children, ...props }) => React.createElement("a", props, children);
  if (nome === "@/lib/data") return { getSession: async () => ({ isAdmin: E.contexto.admin, isGestor: E.contexto.gestor, supabase: {} }) };
  if (nome === "@/lib/portfolio") return { getSnapshotComRaw: async () => E.contexto, getSnapshot: async () => E.contexto.snap };
  if (nome === "@/lib/portfolio/recolha-load") return { carregarCorridasDaRecolha: async () => [] };
  return original.call(this, nome.startsWith("@/") ? path.join(raiz, "src", nome.slice(2)) : nome, parent, main);
};
for (const extensao of [".ts", ".tsx"]) require.extensions[extensao] = (modulo, ficheiro) => {
  const compilado = ts.transpileModule(fs.readFileSync(ficheiro, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }, fileName: ficheiro,
  });
  modulo._compile(compilado.outputText, ficheiro);
};
const { buildSnapshot } = require("../lib/portfolio/snapshot.ts");

/** Dois inquilinos em 13/11/2026; com `atraso`, o primeiro deve outubro (500 €). */
function ensaio(atraso = false, vazio = false) {
  const contract = { id: "c1", property_id: "p1", tenant_name: "JOÃO SILVA", tenant_nif: null,
    pf_contract_no: null, start_date: "2025-01-01", end_date: null, rent: 500, status: "ativo", due_day: 1 };
  const pagos = Array.from({ length: 13 }, (_, i) => {
    const data = new Date(Date.UTC(2025, 10 + i, 1)).toISOString().slice(0, 10);
    return { id: data, contract_id: "c1", ref_month: data, amount: 500, received_date: data,
      method: "transferencia", source: "recibo", notes: null };
  }).filter((p) => !atraso || p.ref_month < "2026-10-01");
  const ancora = { ...contract, id: "c2", property_id: "p2", tenant_name: "Maria" };
  const todos = [...pagos, ...Array.from({ length: 13 }, (_, i) => ({ ...pagos[0],
    id: `ancora${i}`, contract_id: "c2", ref_month: new Date(Date.UTC(2025, 10 + i, 1)).toISOString().slice(0, 10),
  }))];
  const raw = { properties: vazio ? [] : ["p1", "p2"].map((id) => ({ id, name: "Rua do Ensaio", status: "arrendado", typology: "T2" })),
    contracts: vazio ? [] : [contract, ancora], payments: vazio ? [] : todos, paymentsRecentes: vazio ? [] : todos,
    receiptsRecentes: [], receiptsThisMonth: [], landlords: [], owners: [], expenses: [], benchmarks: [],
    rentUpdates: [], coefficients: [], insightState: [], orphanReceipts: 0, historicoCarregado: true };
  return { raw, snap: buildSnapshot(raw, new Date("2026-11-13T12:00:00Z")), admin: false, gestor: true,
    fontes: { eventos: [], movimentos: [], recibos: [] } };
}
