import { Linha, MesesEmFalta, Money, Seccao } from "@/components/kit";
import { Badge } from "@/components/ui";
import { fmtEur, fmtPct, monthLabel } from "@/lib/format";
import { ehBarata } from "@/lib/portfolio/baratas";
import { vagaDaFracao, type ResumoPredio } from "@/lib/portfolio/imoveis";
import { chaveDoInquilino, rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { fonteParadaDoContrato } from "@/lib/portfolio/insights";
import { nomeCurtoDaPessoa } from "@/lib/portfolio/nomes";
import { problemasDaFracao } from "@/lib/portfolio/problemas";
import type { Snapshot } from "@/lib/portfolio/snapshot";
import { arredondarValor, valorDaFracao } from "@/lib/portfolio/valor";
import { atrasosPorFracao, estadoDaFracao, type AtrasoDoContrato, type EstadoDaFracao } from "./modelo";

/** Quem deve primeiro; o estado diz-se uma vez, no título do grupo. */
const GRUPOS: Array<[EstadoDaFracao, string]> = [
  ["em_atraso", "Em atraso"], ["vaga", "Vagas"], ["ocupada", "Arrendadas, sem contrato na app"],
  ["sem_informacao", "Sem informação"], ["em_dia", "Em dia"], ["uso_proprio", "Uso próprio"],
  ["terreno", "Terrenos"], ["vendida", "Vendidas"],
];

type Fracao = ResumoPredio["fracoes"][number];

/** Com atraso, a linha é do contrato que deve; sem atraso, do contrato atual da fração. */
function LinhaDaFracao({ f, snap, atraso }: { f: Fracao; snap: Snapshot; atraso?: AtrasoDoContrato }) {
  const c = f.contracts.find((x) => x.id === atraso?.contractId) ?? f.activeContract;
  const divida = atraso?.divida ?? 0, meses = atraso?.meses ?? [];
  if (!c) {
    const { desde, podiaRender } = vagaDaFracao(f), vaga = estadoDaFracao(f, snap, new Map()) === "vaga";
    return <Linha href={`/fracoes/${f.property.id}`} titulo={f.rotulo}
      sub={vaga ? [desde && `desde ${monthLabel(desde)}`, podiaRender !== null && `podia render ${fmtEur(podiaRender)}/mês`]
        .filter(Boolean).join(" · ") || undefined : undefined} />;
  }
  const fim = problemasDaFracao(f.property.id, { snap, despesas: [], hoje: snap.hoje }).find((p) => p.tipo === "contrato_a_terminar");
  return <Linha href={rotaDoInquilino(chaveDoInquilino(c))} titulo={f.rotulo} tom={divida > 0 ? "perda" : "tinta"}
    sub={<>{nomeCurtoDaPessoa(c.tenant_name)}{divida > 0 && ` · renda ${fmtEur(c.rent)}/mês`}</>}
    valor={divida > 0 ? <Money value={divida} escala="lg" className="text-inherit" /> : `${fmtEur(c.rent)}/mês`}>
    {meses.length > 0 && <MesesEmFalta meses={meses} hoje={snap.hoje} />}
    {fim && <p className="text-[13px] text-tinta-2">{fim.texto}</p>}
    {ehBarata(f) && <div><Badge tone="futuro">
      {f.mercado.deviation === null ? "renda barata" : `renda ${fmtPct(-f.mercado.deviation)} abaixo`}
    </Badge></div>}
  </Linha>;
}

function recibosParadosDesde(fracoes: Fracao[], snap: Snapshot): string | undefined {
  const desde = fracoes.map((f) => fonteParadaDoContrato(snap, f.activeContract!.id)?.desde).filter((d) => d !== undefined).sort()[0];
  return desde && `Sem recibos na app desde ${monthLabel(desde)}.`;
}

export function FracoesDoPredio({ fracoes, snap }: { fracoes: Fracao[]; snap: Snapshot }) {
  const atrasos = atrasosPorFracao(snap);
  const comparadas = fracoes.some((f) => f.activeContract && ehBarata(f) && f.mercado.deviation !== null);
  return <>
    {GRUPOS.map(([estado, titulo]) => {
      const grupo = fracoes.filter((f) => estadoDaFracao(f, snap, atrasos) === estado);
      const linhas = grupo.flatMap((f): Array<{ f: Fracao; atraso?: AtrasoDoContrato }> =>
        atrasos.get(f.property.id)?.map((atraso) => ({ f, atraso })) ?? [{ f }])
        .sort((a, b) => (b.atraso?.divida ?? 0) - (a.atraso?.divida ?? 0));
      if (grupo.length === 0) return null;
      return <Seccao key={estado} titulo={titulo} nota={estado === "sem_informacao" ? recibosParadosDesde(grupo, snap) : undefined}>
        <ul className="stagger divide-y divide-regua rounded-[20px] bg-carta px-4">
          {linhas.map(({ f, atraso }) => <li key={atraso?.contractId ?? f.property.id}>
            <LinhaDaFracao f={f} snap={snap} atraso={atraso} />
          </li>)}
        </ul>
      </Seccao>;
    })}
    {comparadas && <p className="text-[13px] text-tinta-2">«Abaixo» compara a renda com o preço de mercado da zona.</p>}
  </>;
}

/** Quanto vale cada fração. Cada origem explica-se uma vez, no título da lista. */
export function ValoresDasFracoes({ fracoes }: { fracoes: Fracao[] }) {
  const valores = fracoes.flatMap((f) => { const v = valorDaFracao(f); return v ? [{ f, v }] : []; });
  if (valores.length === 0) return null;
  return <details className="rounded-[20px] bg-carta px-4 py-1 text-sm text-tinta-2">
    <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-tinta">Detalhes</summary>
    <div className="space-y-4 pb-3">
      {([["mercado", "Valor estimado pelo mercado"], ["financas", "Valor das Finanças"]] as const).map(([fonte, titulo]) => {
        const lista = valores.filter(({ v }) => v.fonte === fonte);
        return lista.length > 0 && <div key={fonte}>
          <p className="font-semibold text-tinta">{titulo}</p>
          <ul>{lista.map(({ f, v }) => <li key={f.property.id} className="flex justify-between gap-3 py-1">
            <span className="min-w-0 [overflow-wrap:anywhere]">{f.rotulo}</span><Money value={arredondarValor(v.valor)} />
          </li>)}</ul>
        </div>;
      })}
    </div>
  </details>;
}
