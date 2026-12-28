import type { ComponentProps } from "react";
import Link from "next/link";
import { PropertyFormButton } from "@/components/forms";
import { MapaDeAreas } from "@/components/graficos/mapa-areas";
import { ListaTerrenos } from "@/components/imoveis/cartao-predio";
import { ListaPredios, ORDENS } from "@/components/imoveis/lista-predios";
import { contar, nomesDosPredios, vistasDoMapa } from "@/components/imoveis/modelo";
import { ValorTotal } from "@/components/imoveis/valor-total";
import { CasasVazias } from "@/components/imoveis/vazias";
import { Lede, Seccao } from "@/components/kit";
import { geoOptionsFromBenchmarks } from "@/lib/calc";
import { getSession } from "@/lib/data";
import { nomeProprio } from "@/lib/format";
import { getSnapshot } from "@/lib/portfolio";
import { casasVazias, filtrarPredios, resumirPredios } from "@/lib/portfolio/imoveis";
import { fetchGeoOptions } from "@/lib/portfolio/load";
import { valorDaCarteira } from "@/lib/portfolio/valor";

export const dynamic = "force-dynamic";

const LEGENDA: ComponentProps<typeof MapaDeAreas>["legenda"] = [
  { tom: "perda", texto: "com dívida" }, { tom: "futuro", texto: "com renda barata" },
  { tom: "tinta", texto: "tudo normal" }, { tom: "neutro", texto: "sem renda na app" },
];

async function NovaFracao() {
  const [{ supabase }, snap] = await Promise.all([getSession(), getSnapshot()]);
  const landlords = Array.from(new Map(snap.ativos.flatMap((a) =>
    a.titulares.map((t) => [t.landlord.id, { ...t.landlord, name: nomeProprio(t.landlord.name) }] as const),
  )).values()).sort((a, b) => a.name.localeCompare(b.name, "pt"));
  return <PropertyFormButton landlords={landlords} geoOptions={geoOptionsFromBenchmarks(await fetchGeoOptions(supabase))} />;
}

export default async function Imoveis({ searchParams }: { searchParams: Promise<{ f?: string; ordem?: string }> }) {
  const [{ isAdmin }, snap, sp] = await Promise.all([getSession(), getSnapshot(), searchParams]);
  const ordem = ORDENS.find((o) => o.id === sp.ordem)?.id ?? "estado";
  const todos = resumirPredios(snap);
  const nomes = nomesDosPredios(todos, snap.nomesCurtos);
  const predios = todos.filter((p) => p.tipo !== "terrenos");
  const terrenos = filtrarPredios(todos, { ordem: "nome" }).filter((p) => p.tipo === "terrenos");
  const nFracoes = predios.reduce((s, p) => s + p.correntes, 0);
  return <div data-largo className="mx-auto w-full max-w-2xl space-y-6 tabular-nums lg:max-w-none">
    <Lede title="Imóveis">{contar(predios.length, "prédio", "prédios")} · {contar(nFracoes, "fração", "frações")}</Lede>
    {todos.length === 0 ? <div className="vazio rounded-[20px] bg-carta p-5 text-sm text-tinta-2">Ainda não há imóveis.</div> :
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="min-w-0 space-y-6">
          <ValorTotal total={valorDaCarteira(snap)} />
          <div className="hidden md:block"><MapaDeAreas emColuna vistas={vistasDoMapa(predios, nomes)} legenda={LEGENDA} /></div>
          <CasasVazias {...casasVazias(snap.ativos)} nomes={snap.nomesCurtos} />
        </div>
        <div className="min-w-0 space-y-6">
          {predios.length > 0 && <ListaPredios predios={predios} nomes={nomes} filtro={sp.f} ordem={ordem} />}
          {terrenos.length > 0 && <Seccao titulo="Terrenos"><ListaTerrenos predios={terrenos} nomes={nomes} /></Seccao>}
        </div>
      </div>}
    <nav aria-label="Outras consultas" className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-tinta-2">
      {[["/contratos", "Contratos"], ["/arquivo", "Documentos"]].map(([href, nome]) =>
        <Link key={href} href={href} className="inline-flex min-h-11 items-center hover:text-tinta">{nome}</Link>)}
    </nav>
    {isAdmin && await NovaFracao()}
  </div>;
}
