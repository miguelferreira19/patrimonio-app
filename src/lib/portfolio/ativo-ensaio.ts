// Fração sintética para os checks de valor, baratas e dependência. Não é usada pela app.
import { marketView } from "../calc";
import type { MarketBenchmark, Property } from "../types";
import type { Ativo } from "./snapshot";

const bench = [{ dicofre: "9999", level: "concelho", name: "X", period: "2026T1", rent_median_m2: 7, sale_median_m2: 1500 },
  { dicofre: "1823", level: "concelho", name: "V", period: "2026T1", rent_median_m2: 7, sale_median_m2: null }] as unknown as MarketBenchmark[];
export function ativo(id: string, o: { typology?: string; area?: number | null; vpt?: number; renda?: number; matriz?: string; status?: string; quota?: number; inquilino?: string; subir?: number; breve?: string; concelho?: string; dicofre?: string; terreno?: number }): Ativo {
  const property = { id, name: `Casa ${id}`, matriz_article: o.matriz ?? `1-U-${id}`, address: null, dicofre: o.dicofre ?? "999901", municipality: o.concelho ?? "Xis",
    typology: o.typology ?? "T2", area_m2: o.area === undefined ? 100 : o.area, terreno_m2: o.terreno ?? null, vpt: o.vpt ?? null, status: o.status ?? "arrendado" } as unknown as Property;
  const activeContract = o.renda ? { id: `c${id}`, rent: o.renda, tenant_name: o.inquilino ?? `Pessoa ${id}`, tenant_nif: null } : null;
  return { property, activeContract, corrente: true, titulares: [{ landlord: { id: "L", name: "Ana" }, quota: o.quota ?? 100 }],
    mercado: marketView(property, (activeContract ?? undefined) as never, bench),
    rendaAtualizavel: o.subir ? { eligible: true, suggestedRent: o.subir, effectiveFrom: "2027-01-20", baseDate: "2024-01-01" }
      : o.breve ? { eligible: false, podeEnviarCarta: o.breve < "2027-03", suggestedRent: 9999, eligibleSince: o.breve, effectiveFrom: o.breve, baseDate: "2026-02-01" } : null } as unknown as Ativo;
}
