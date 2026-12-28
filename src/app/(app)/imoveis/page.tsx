import Link from "next/link";
import { PropertyFormButton } from "@/components/forms";
import { MapaDeAreas } from "@/components/graficos/mapa-areas";
import { CartaoPredio, ListaTerrenos } from "@/components/imoveis/cartao-predio";
import { contar, vistasDoMapa } from "@/components/imoveis/modelo";
import { ValorTotal } from "@/components/imoveis/valor-total";
import { CasasVazias } from "@/components/imoveis/vazias";
import { Lede, Pilulas, Seccao } from "@/components/kit";
import { geoOptionsFromBenchmarks } from "@/lib/calc";
import { getSession } from "@/lib/data";
import { nomeProprio } from "@/lib/format";
import { getSnapshot } from "@/lib/portfolio";
import { casasVazias, filtrarPredios, resumirPredios, type OrdemImoveis } from "@/lib/portfolio/imoveis";
import { fetchGeoOptions } from "@/lib/portfolio/load";
import { valorDaCarteira } from "@/lib/portfolio/valor";

export const dynamic = "force-dynamic";

const ORDENS: Array<{ id: OrdemImoveis; rotulo: string }> = [
  { id: "valor", rotulo: "Valor" }, { id: "renda", rotulo: "Renda" }, { id: "rendimento", rotulo: "Rendimento" },
  { id: "estado", rotulo: "Estado" }, { id: "nome", rotulo: "Nome" },
];

async function NovaFracao() {
  const [{ supabase }, snap] = await Promise.all([getSession(), getSnapshot()]);
  const landlords = Array.from(new Map(snap.ativos.flatMap((a) =>
    a.titulares.map((t) => [t.landlord.id, { ...t.landlord, name: nomeProprio(t.landlord.name) }] as const),
  )).values()).sort((a, b) => a.name.localeCompare(b.name, "pt"));
  return <PropertyFormButton landlords={landlords} geoOptions={geoOptionsFromBenchmarks(await fetchGeoOptions(supabase))} />;
}

export default async function Imoveis({ searchParams }: { searchParams: Promise<{ ordem?: string }> }) {
  const [{ isAdmin }, snap, sp] = await Promise.all([getSession(), getSnapshot(), searchParams]);
  const ordem = ORDENS.find((o) => o.id === sp.ordem)?.id ?? "valor";
  const todos = filtrarPredios(resumirPredios(snap), { ordem });
  const predios = todos.filter((p) => p.tipo !== "terrenos");
  const terrenos = todos.filter((p) => p.tipo === "terrenos");
  const nFracoes = predios.reduce((s, p) => s + p.correntes, 0);
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <Lede title="Imóveis">{contar(predios.length, "prédio", "prédios")} · {contar(nFracoes, "fração", "frações")}</Lede>
    {todos.length === 0 ? <div className="vazio rounded-[20px] bg-carta p-5 text-sm text-tinta-2">Ainda não há imóveis.</div> : <>
      <ValorTotal total={valorDaCarteira(snap)} />
      <MapaDeAreas vistas={vistasDoMapa(todos)} legenda={[
        { tom: "perda", texto: "com dívida" }, { tom: "futuro", texto: "com renda barata" },
        { tom: "tinta", texto: "tudo normal" }, { tom: "neutro", texto: "sem renda na app" },
      ]} />
      <CasasVazias {...casasVazias(snap.ativos)} />
      <Pilulas ativo={ordem} itens={ORDENS.map((o) => ({ ...o, href: `/imoveis?ordem=${o.id}` }))} />
      <ul className="stagger space-y-3">
        {predios.map((p) => <li key={p.chave}><CartaoPredio p={p} /></li>)}
      </ul>
      {terrenos.length > 0 && <Seccao titulo="Terrenos"><ListaTerrenos predios={terrenos} /></Seccao>}
    </>}
    <nav aria-label="Outras consultas" className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-tinta-2">
      {[["/contratos", "Contratos"], ["/arquivo", "Documentos"], ["/carteira", "Histórico mensal"]].map(([href, nome]) =>
        <Link key={href} href={href} className="inline-flex min-h-11 items-center hover:text-tinta">{nome}</Link>)}
    </nav>
    {isAdmin && await NovaFracao()}
  </div>;
}
