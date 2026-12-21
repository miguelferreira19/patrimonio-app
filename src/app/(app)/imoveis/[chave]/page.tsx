import Link from "next/link";
import { notFound } from "next/navigation";
import { ESTADO_DA_FRACAO, estadoDaFracao, mesesEmFaltaPorContrato } from "@/components/imoveis/modelo";
import { ListaProblemas } from "@/components/imoveis/problemas";
import { Bloco, Lede, Linha, MesesEmFalta, Money, Seccao } from "@/components/kit";
import { Badge } from "@/components/ui";
import { getSession } from "@/lib/data";
import { fmtEur, fmtPct, nomeProprio } from "@/lib/format";
import { getSnapshot } from "@/lib/portfolio";
import { ehBarata } from "@/lib/portfolio/baratas";
import { resumirPredios, type ResumoPredio } from "@/lib/portfolio/imoveis";
import { chaveDoInquilino, rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { nomeDaFracao, normalizarMorada } from "@/lib/portfolio/predios";
import { problemasDaFracao } from "@/lib/portfolio/problemas";
import { carregarEntradaDeProblemas } from "@/lib/portfolio/problemas-load";
import type { Ativo } from "@/lib/portfolio/snapshot";
import { arredondarValor, valorDaFracao } from "@/lib/portfolio/valor";

export const dynamic = "force-dynamic";

function Numeros({ p }: { p: ResumoPredio }) {
  const { valor, rendimento } = p.valor;
  return <div className="grid grid-cols-2 gap-2.5">
    <Bloco tom="tinta" rotulo="Renda" legenda="por mês" valor={<Money value={p.renda} escala="xl" className="text-inherit" />} />
    {valor > 0 && <Bloco tom="futuro" rotulo="Valor" legenda="estimativa"
      valor={<Money value={arredondarValor(valor)} escala="xl" className="text-inherit" />} />}
    {rendimento !== null && <Bloco tom="neutro" rotulo="Rendimento" legenda="por ano"
      valor={<span className="text-2xl tracking-normal">{fmtPct(rendimento, 1)}</span>} />}
    {p.divida > 0 && <Bloco tom="perda" rotulo="Em atraso"
      valor={<Money value={p.divida} escala="xl" className="text-inherit" />} />}
  </div>;
}

function ValorDaLinha({ f }: { f: Ativo }) {
  const v = valorDaFracao(f);
  const desvio = f.mercado.deviation;
  if (!v && !ehBarata(f)) return null;
  return <div className="flex flex-wrap items-center gap-2 text-[13px] text-tinta-2">
    {v && <span>{v.fonte === "mercado" ? "Vale cerca de" : "Valor das Finanças"} {fmtEur(arredondarValor(v.valor))}</span>}
    {ehBarata(f) && <Badge tone="futuro">{desvio === null ? "renda barata" : `${fmtPct(-desvio)} abaixo do mercado`}</Badge>}
  </div>;
}

export default async function Predio({ params }: { params: Promise<{ chave: string }> }) {
  const [{ chave }, snap, { supabase }] = await Promise.all([params, getSnapshot(), getSession()]);
  const p = resumirPredios(snap).find((x) => x.chave === decodeURIComponent(chave));
  if (!p) notFound();
  const entrada = await carregarEntradaDeProblemas(supabase, snap, snap.hoje);
  const emFalta = mesesEmFaltaPorContrato(snap);
  const fracoes = p.fracoes.map((f) => ({ ...f, estado: estadoDaFracao(f, snap, emFalta),
    problemas: problemasDaFracao(f.property.id, entrada) }));
  const problemas = fracoes.flatMap((f) => f.problemas.filter((problema) => problema.gravidade >= 2)
    .map((problema) => ({ problema, fracao: nomeDaFracao(f.property) })))
    .sort((a, b) => b.problema.gravidade - a.problema.gravidade || (b.problema.valor ?? 0) - (a.problema.valor ?? 0));
  const titulares = Array.from(new Set(p.fracoes.flatMap((f) => f.titulares.map((t) => nomeProprio(t.landlord.name)))));
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <nav aria-label="Localização"><Link href="/imoveis" className="inline-flex min-h-11 items-center text-sm font-semibold text-tinta-2">‹ Imóveis</Link></nav>
    <Lede title={p.nome}>
      {p.morada ?? normalizarMorada(p.fracoes[0]?.property.address)}
      {titulares.length > 0 && <span className="block text-sm">{titulares.join(" · ")}</span>}
    </Lede>
    <Numeros p={p} />
    <Seccao titulo="Frações">
      {fracoes.length === 0 ? <div className="vazio">Sem frações.</div> : <ul className="stagger divide-y divide-regua rounded-[20px] bg-carta px-4">
        {fracoes.map((f) => <li key={f.property.id}>
          <Linha href={f.activeContract ? rotaDoInquilino(chaveDoInquilino(f.activeContract)) : `/fracoes/${f.property.id}`}
            titulo={f.rotulo} tom={f.estado === "em_atraso" ? "perda" : "tinta"}
            sub={f.activeContract ? nomeProprio(f.activeContract.tenant_name) : undefined}
            valor={f.activeContract && <Money value={f.activeContract.rent} escala="lg" />}
            etiqueta={ESTADO_DA_FRACAO[f.estado]}>
            {f.activeContract && <MesesEmFalta meses={emFalta.get(f.activeContract.id) ?? []} hoje={snap.hoje} />}
            {f.activeContract && <ValorDaLinha f={f} />}
          </Linha>
        </li>)}
      </ul>}
    </Seccao>
    <ListaProblemas itens={problemas} />
  </div>;
}
