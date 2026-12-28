import { notFound } from "next/navigation";
import { lerArquivo } from "@/components/documentos/lista";
import { estadoDaFracao } from "@/components/imoveis/modelo";
import { geoOptionsFromBenchmarks } from "@/lib/calc";
import { getSession } from "@/lib/data";
import { escopoSeguro } from "@/lib/documentos";
import { nomeProprio } from "@/lib/format";
import { paginateAll } from "@/lib/paginate";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { fetchGeoOptions } from "@/lib/portfolio/load";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import { linhas } from "@/lib/supabase/dados";
import type { Receipt } from "@/lib/types";

export async function carregarFracao(id: string) {
  const [{ snap, raw }, { supabase, isAdmin }] = await Promise.all([getSnapshotComRaw(), getSession()]);
  const ativo = snap.ativos.find((a) => a.property.id === id);
  if (!ativo) notFound();
  const [arquivo, recibos, geo] = await Promise.all([
    lerArquivo(supabase),
    paginateAll<Receipt>(async (de, ate) => linhas<Receipt>(await supabase.from("receipts").select("*")
      .eq("property_id", id).order("ref_month", { ascending: false }).order("id").range(de, ate), "receipts")),
    isAdmin ? fetchGeoOptions(supabase) : Promise.resolve([]),
  ]);
  const property = ativo.property;
  const owners = raw.owners.filter((o) => o.property_id === id);
  return {
    ativo, property, owners, isAdmin, snap,
    estado: estadoDaFracao(ativo, snap, new Map()),
    rotulo: nomeDaFracao(property),
    landlords: raw.landlords,
    titulares: owners.map((o) => ({
      id: o.landlord_id, quota: o.quota, confirmada: o.quota_confirmed === true,
      nome: nomeProprio(raw.landlords.find((l) => l.id === o.landlord_id)?.name ?? "Proprietário"),
    })),
    geoOptions: geoOptionsFromBenchmarks(geo),
    recibos: recibos.filter((r) => !r.cancelled).slice(0, 24),
    despesas: raw.expenses.filter((e) => e.property_id === id)
      .sort((a, b) => b.expense_date.localeCompare(a.expense_date)).slice(0, 50),
    atualizacoes: raw.rentUpdates.filter((u) => ativo.contracts.some((c) => c.id === u.contract_id))
      .sort((a, b) => b.effective_date.localeCompare(a.effective_date)),
    // Um artigo só com espaços daria o escopo "geral", que é só da administração.
    docs: property.matriz_article?.trim() ? arquivo.docs.filter((d) => d.escopo === escopoSeguro(property.matriz_article!)) : [],
  };
}

export type DadosFracao = Awaited<ReturnType<typeof carregarFracao>>;
