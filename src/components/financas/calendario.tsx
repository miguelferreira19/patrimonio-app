import { Bloco, Lede, Linha, Money, Seccao } from "@/components/kit";
import { Badge, buttonClass, EmptyState } from "@/components/ui";
import { fmtEur, monthLabel, nomeProprio } from "@/lib/format";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { carregarCalendario } from "@/lib/portfolio/financas-load";
import type { PrazoDoAno } from "@/lib/portfolio/agenda";
import { calendarioVisivel, juntarCartas, prazosFeitos, tituloDoGrupo } from "./modelo";
import EstadoPrazo from "./estado-prazo";

export default async function Calendario({ isAdmin }: { isAdmin: boolean }) {
  const { raw } = await getSnapshotComRaw();
  const { hoje, prazos } = await carregarCalendario(prazosFeitos(raw.insightState));
  const c = calendarioVisivel(prazos, hoje);
  return <div className="space-y-6">
    <Lede title="Calendário" actions={<a href="/api/agenda" className={buttonClass({ variant: "outline" })}>Calendário .ics</a>} />
    <Bloco tom="futuro" rotulo="Próximo prazo" valor={c.proximo ? `${Number(c.proximo.dia.slice(8, 10))} ${monthLabel(c.proximo.dia, false)}` : "Sem prazos"}
      legenda={c.tituloDoProximo}>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm">A pagar nos próximos 90 dias</span>
        <Money value={c.valor90Dias} escala="xl" className="text-inherit" />
      </div>
      <span className="text-xs">Valores conhecidos{c.incluiEstimativas ? " · inclui estimativas" : ""}</span>
    </Bloco>
    {!c.meses.some((m) => m.prazos.length > 0) && <EmptyState>Sem prazos.</EmptyState>}
    {c.meses.filter((m) => m.prazos.length > 0).map(({ mes, prazos: lista }) => <Seccao key={mes} titulo={monthLabel(mes, true)}>
      <ul className="stagger divide-y divide-regua">{juntarCartas(lista).map((g) => <li key={g[0].id}>
        {g.length === 1 ? <Prazo prazo={g[0]} isAdmin={isAdmin} /> : <Cartas grupo={g} isAdmin={isAdmin} />}
      </li>)}</ul>
    </Seccao>)}
  </div>;
}

const Dia = ({ dia }: { dia: string }) =>
  <span className="mt-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-carta text-sm font-semibold tabular-nums">
    {dia.slice(8, 10)}
  </span>;

function Cartas({ grupo, isAdmin }: { grupo: PrazoDoAno[]; isAdmin: boolean }) {
  const ganho = grupo.reduce((s, p) => s + (p.valor ?? 0), 0);
  return <details className="py-2">
    <summary className="flex cursor-pointer list-none items-start gap-3">
      <Dia dia={grupo[0].dia} />
      <span className="min-w-0 flex-1 py-2">
        <span className="block font-semibold text-tinta">{tituloDoGrupo(grupo)}</span>
        <span className="block text-sm text-tinta-2">
          {ganho > 0 && <>Mais {fmtEur(ganho)} por ano. </>}<span className="underline underline-offset-2">Ver quais</span>
        </span>
      </span>
      {grupo[0].feito && <Badge tone="confirmado">Feito</Badge>}
    </summary>
    <ul className="divide-y divide-regua">{grupo.map((p) => <li key={p.id}><Prazo prazo={p} isAdmin={isAdmin} /></li>)}</ul>
  </details>;
}

function Prazo({ prazo: p, isAdmin }: { prazo: PrazoDoAno; isAdmin: boolean }) {
  return <div className="flex items-start gap-3 py-2">
    <Dia dia={p.dia} />
    <div className="min-w-0 flex-1">
      <Linha titulo={p.titulo} sub={p.senhorio ? nomeProprio(p.senhorio)
        : p.tipo === "renda" && p.valor ? `Mais ${fmtEur(p.valor)} por ano` : undefined}
        valor={p.tipo === "renda" ? undefined : <Money value={p.valor} />} etiqueta={<span className="flex flex-wrap gap-2">
          {p.estimado && <Badge tone="futuro">estimado</Badge>}{p.feito && <Badge tone="confirmado">Feito</Badge>}
        </span>} />
      <div className="flex flex-wrap items-start gap-3">
        {isAdmin && <EstadoPrazo id={p.id} feito={p.feito} />}
        {p.nota && <details className="min-w-0 text-sm text-tinta-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
          <p className="pb-2">{p.nota}</p>
        </details>}
      </div>
    </div>
  </div>;
}
