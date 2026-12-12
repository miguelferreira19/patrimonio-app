import Link from "next/link";
import { notFound } from "next/navigation";
import { ESTADO_DA_FRACAO, estadoDaFracao, mesesEmFaltaPorContrato } from "@/components/imoveis/modelo";
import { ListaProblemas } from "@/components/imoveis/problemas";
import { Bloco, Lede, Linha, MesesEmFalta, Money, Seccao } from "@/components/kit";
import { getSession } from "@/lib/data";
import { nomeProprio } from "@/lib/format";
import { getSnapshot } from "@/lib/portfolio";
import { resumirPredios } from "@/lib/portfolio/imoveis";
import { chaveDoInquilino } from "@/lib/portfolio/inquilinos";
import { nomeDaFracao, normalizarMorada } from "@/lib/portfolio/predios";
import { problemasDaFracao } from "@/lib/portfolio/problemas";
import { carregarEntradaDeProblemas } from "@/lib/portfolio/problemas-load";

export const dynamic = "force-dynamic";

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
    <div className={`grid gap-2.5 ${p.divida > 0 ? "grid-cols-2" : "grid-cols-1"}`}>
      <Bloco tom="tinta" rotulo="Renda" legenda="por mês" valor={<Money value={p.renda} escala="xl" className="text-inherit" />} />
      {p.divida > 0 && <Bloco tom="perda" rotulo="Em atraso"
        valor={<Money value={p.divida} escala="xl" className="text-inherit" />} />}
    </div>
    <Seccao titulo="Frações">
      {fracoes.length === 0 ? <div className="vazio">Sem frações.</div> : <ul className="stagger divide-y divide-regua rounded-[20px] bg-carta px-4">
        {fracoes.map((f) => <li key={f.property.id}>
          <Linha href={f.activeContract ? `/inquilinos/${encodeURIComponent(chaveDoInquilino(f.activeContract))}` : `/fracoes/${f.property.id}`}
            titulo={f.rotulo} tom={f.estado === "em_atraso" ? "perda" : "tinta"}
            sub={f.activeContract ? nomeProprio(f.activeContract.tenant_name) : undefined}
            valor={f.activeContract && <Money value={f.activeContract.rent} escala="lg" />}
            etiqueta={ESTADO_DA_FRACAO[f.estado]}>
            {f.activeContract && <MesesEmFalta meses={emFalta.get(f.activeContract.id) ?? []} hoje={snap.hoje} />}
          </Linha>
        </li>)}
      </ul>}
    </Seccao>
    <ListaProblemas itens={problemas} />
  </div>;
}
