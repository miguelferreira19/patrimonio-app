import { isCurrentProperty, missingFichaFields } from "@/lib/calc";
import { paginateAll } from "@/lib/paginate";
import { linhas } from "@/lib/supabase/dados";
import type { getSession } from "@/lib/data";
import type { Landlord, MarketBenchmark, Profile, Property, UpdateCoefficient } from "@/lib/types";

type Supabase = Awaited<ReturnType<typeof getSession>>["supabase"];

/** Linha parcial de market_benchmarks só com os campos usados para agregar o painel INE. */
interface IneBenchmarkRow {
  period: string;
  source: string;
  level: string;
  fetched_at: string;
}

/** Um erro numa contagem tem de se ver: nunca passa por zero. */
function contagem(q: { count: number | null; error: { message: string } | null }, onde: string): number {
  if (q.error || q.count === null) {
    throw new Error(`Falhou a contagem de ${onde}: ${q.error?.message || "sem resposta"}`);
  }
  return q.count;
}

async function lerContagens(supabase: Supabase) {
  const contar = (tabela: string) => supabase.from(tabela).select("id", { count: "exact", head: true });
  const [p, c, r] = await Promise.all([contar("properties"), contar("contracts"), contar("receipts")]);
  return {
    fracoes: contagem(p, "properties"),
    contratos: contagem(c, "contracts"),
    recibos: contagem(r, "receipts"),
  };
}

async function lerIne(supabase: Supabase) {
  // PAGINADO: uma linha por território e período; passa das 1000 no próximo trimestre.
  const rows = await paginateAll<IneBenchmarkRow>(async (from, to) => {
    const { data, error } = await supabase
      .from("market_benchmarks")
      .select("period,source,level,fetched_at")
      .eq("source", "ine")
      .order("id", { ascending: true })
      .range(from, to);
    if (error) throw new Error(`Falhou a leitura de market_benchmarks (INE): ${error.message}`);
    return (data ?? []) as IneBenchmarkRow[];
  });
  return {
    total: rows.length,
    periodos: Array.from(new Set(rows.map((r) => r.period))).sort((a, b) => b.localeCompare(a)),
    atualizado: rows.reduce<string | null>((max, r) => (!max || r.fetched_at > max ? r.fetched_at : max), null),
  };
}

/** Só as frações CORRENTES: um terreno sem área e um imóvel vendido não bloqueiam análise
 *  nenhuma, e enchiam a lista de linhas que nunca se vão preencher (P0-2c). */
function fichasPorCompletar(properties: Property[]) {
  return properties
    .filter(isCurrentProperty)
    .map((p) => ({
      id: p.id,
      name: p.name,
      emFalta: missingFichaFields(p),
      area_m2: p.area_m2,
      typology: p.typology,
      vpt: p.vpt,
    }))
    .filter((f) => f.emFalta.length > 0);
}

export async function carregarAdmin(supabase: Supabase) {
  const [contagens, ine, landlordsQ, profilesQ, manualQ, coefficientsQ, propertiesQ] = await Promise.all([
    lerContagens(supabase),
    lerIne(supabase),
    supabase.from("landlords").select("*").order("name"),
    supabase.from("profiles").select("*"),
    supabase.from("market_benchmarks").select("*").eq("source", "manual").order("dicofre"),
    supabase.from("update_coefficients").select("*"),
    supabase.from("properties").select("id,name,matriz_article,area_m2,typology,dicofre,vpt,status").order("name"),
  ]);
  return {
    contagens,
    ine,
    landlords: linhas<Landlord>(landlordsQ, "landlords"),
    profiles: linhas<Profile>(profilesQ, "profiles"),
    manuais: linhas<MarketBenchmark>(manualQ, "market_benchmarks (manuais)"),
    coeficientes: linhas<UpdateCoefficient>(coefficientsQ, "update_coefficients"),
    fichas: fichasPorCompletar(linhas<Property>(propertiesQ, "properties")),
  };
}
