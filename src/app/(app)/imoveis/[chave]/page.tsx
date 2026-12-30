import Link from "next/link";
import { notFound } from "next/navigation";
import { FracoesDoPredio, ValoresDasFracoes } from "@/components/imoveis/fracoes-do-predio";
import { Bloco, Lede, Money } from "@/components/kit";
import { getSession } from "@/lib/data";
import { fmtPct } from "@/lib/format";
import { getSnapshot } from "@/lib/portfolio";
import { resumirPredios, type ResumoPredio } from "@/lib/portfolio/imoveis";
import { nomeCurtoDaPessoa } from "@/lib/portfolio/nomes";
import { normalizarMorada } from "@/lib/portfolio/predios";
import { arredondarValor } from "@/lib/portfolio/valor";

export const dynamic = "force-dynamic";

function Numeros({ p }: { p: ResumoPredio }) {
  const { valor, rendimento, fonte } = p.valor;
  return <div className="grid grid-cols-2 gap-2.5">
    {p.divida > 0 && <Bloco tom="perda" rotulo="Em atraso"
      valor={<Money value={p.divida} escala="xl" className="text-inherit" />} />}
    {p.renda > 0 && <Bloco tom="tinta" rotulo="Renda" legenda="por mês" valor={<Money value={p.renda} escala="xl" className="text-inherit" />} />}
    {valor > 0 && <Bloco tom="futuro" rotulo="Valor" legenda={fonte === "mercado" ? "estimativa" : "valor das Finanças"}
      valor={<Money value={arredondarValor(valor)} escala="xl" className="text-inherit" />} />}
    {rendimento !== null && <Bloco tom="neutro" rotulo="Rendimento" legenda="por ano"
      valor={<span className="text-2xl tracking-normal">{fmtPct(rendimento, 1)}</span>} />}
  </div>;
}

export default async function Predio({ params }: { params: Promise<{ chave: string }> }) {
  const [{ chave }, snap] = await Promise.all([params, getSnapshot(), getSession()]);
  const p = resumirPredios(snap).find((x) => x.chave === decodeURIComponent(chave));
  if (!p) notFound();
  const morada = p.morada ?? normalizarMorada(p.fracoes[0]?.property.address);
  const titulares = Array.from(new Set(p.fracoes.flatMap((f) => f.titulares.map((t) => nomeCurtoDaPessoa(t.landlord.name)))));
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <nav aria-label="Localização"><Link href="/imoveis" className="inline-flex min-h-11 items-center text-sm font-semibold text-tinta-2">‹ Imóveis</Link></nav>
    <Lede title={p.nome}>
      {morada !== p.nome && morada}
      {titulares.length > 0 && <span className="block text-sm">{titulares.join(" · ")}</span>}
    </Lede>
    <Numeros p={p} />
    <FracoesDoPredio fracoes={p.fracoes} snap={snap} />
    <ValoresDasFracoes fracoes={p.fracoes} />
  </div>;
}
