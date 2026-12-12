import Link from "next/link";
import { PropertyFormButton } from "@/components/forms";
import { CartaoPredio } from "@/components/imoveis/cartao-predio";
import { Lede } from "@/components/kit";
import { geoOptionsFromBenchmarks } from "@/lib/calc";
import { getSession } from "@/lib/data";
import { nomeProprio } from "@/lib/format";
import { getSnapshot } from "@/lib/portfolio";
import { filtrarPredios, resumirPredios } from "@/lib/portfolio/imoveis";
import { fetchGeoOptions } from "@/lib/portfolio/load";

export const dynamic = "force-dynamic";

async function NovaFracao() {
  const [{ supabase }, snap] = await Promise.all([getSession(), getSnapshot()]);
  const landlords = Array.from(new Map(snap.ativos.flatMap((a) =>
    a.titulares.map((t) => [t.landlord.id, { ...t.landlord, name: nomeProprio(t.landlord.name) }] as const),
  )).values()).sort((a, b) => a.name.localeCompare(b.name, "pt"));
  return <PropertyFormButton landlords={landlords} geoOptions={geoOptionsFromBenchmarks(await fetchGeoOptions(supabase))} />;
}

export default async function Imoveis() {
  const [{ isAdmin }, snap] = await Promise.all([getSession(), getSnapshot()]);
  const predios = filtrarPredios(resumirPredios(snap), { ordem: "estado" });
  const nVagas = snap.correntes.filter((a) => !a.activeContract).length;
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <Lede title="Imóveis">{predios.length} {predios.length === 1 ? "prédio" : "prédios"} · {snap.correntes.length} {snap.correntes.length === 1 ? "fração" : "frações"} · {nVagas} {nVagas === 1 ? "vaga" : "vagas"}</Lede>
    {predios.length === 0 ? <div className="vazio rounded-[20px] bg-carta p-5 text-sm text-tinta-2">Ainda não há imóveis.</div>
      : <ul className="stagger space-y-3">
        {predios.map((p) => <li key={p.chave}><CartaoPredio p={p} /></li>)}
      </ul>}
    <nav aria-label="Outras consultas" className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-tinta-2">
      {[["/contratos", "Contratos"], ["/arquivo", "Documentos"], ["/carteira", "Histórico mensal"]].map(([href, nome]) =>
        <Link key={href} href={href} className="inline-flex min-h-11 items-center hover:text-tinta">{nome}</Link>)}
    </nav>
    {isAdmin && await NovaFracao()}
  </div>;
}
