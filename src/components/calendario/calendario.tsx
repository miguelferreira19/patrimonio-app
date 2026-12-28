import { Bloco, Lede, Linha, Money, Seccao } from "@/components/kit";
import { Badge, buttonClass, EmptyState } from "@/components/ui";
import { fmtEur, monthLabel, nomeProprio } from "@/lib/format";
import { carregarCalendario } from "@/lib/portfolio/financas-load";
import type { PrazoDoAno } from "@/lib/portfolio/agenda";
import { calendarioVisivel, porData, type DataDoCalendario } from "@/lib/portfolio/calendario";
import { BotaoFeito } from "@/components/botao-feito";

export default async function Calendario({ isAdmin }: { isAdmin: boolean }) {
  const { hoje, prazos } = await carregarCalendario();
  const c = calendarioVisivel(prazos, hoje);
  return <div className="space-y-6">
    <Lede title="Calendário" actions={<a href="/api/agenda" className={buttonClass({ variant: "outline" })}>Calendário .ics</a>} />
    <Topo c={c} hoje={hoje} />
    {!c.meses.some((m) => m.prazos.length > 0) && <EmptyState>Sem prazos.</EmptyState>}
    {c.meses.filter((m) => m.prazos.length > 0).map(({ mes, prazos: doMes }) => <Seccao key={mes} titulo={monthLabel(mes, true)}>
      <ul className="stagger divide-y divide-regua">{porData(doMes).map((d) => <li key={d.dia}>
        {d.prazos.length === 1 ? <Prazo prazo={d.prazos[0]} isAdmin={isAdmin} /> : <Data data={d} isAdmin={isAdmin} />}
      </li>)}</ul>
    </Seccao>)}
  </div>;
}

/** "31 mai", com o ano quando não é o corrente. */
const dataCurta = (dia: string, hoje: string) =>
  `${Number(dia.slice(8, 10))} ${monthLabel(dia, dia.slice(0, 4) !== hoje.slice(0, 4))}`;

const faltaSaber = (n: number) => n === 1 ? "falta saber 1 valor" : `falta saber ${n} valores`;

function Topo({ c, hoje }: { c: ReturnType<typeof calendarioVisivel>; hoje: string }) {
  const p = c.proximoPagamento;
  return <Bloco tom="futuro" rotulo="Próximo prazo" valor={c.proximo ? dataCurta(c.proximo.dia, hoje) : "Sem prazos"}
    legenda={c.tituloDoProximo}>
    {p && <div className="mt-3">
      <p className="text-sm font-semibold">Próximo pagamento</p>
      {p.dia !== c.proximo?.dia && <p className="text-sm [overflow-wrap:anywhere]">{dataCurta(p.dia, hoje)} · {p.titulo}</p>}
      {p.valor === null ? <p className="text-sm">valor por saber</p> : <p><Money value={p.valor} escala="xl" className="text-inherit" /></p>}
      <p className="text-xs">
        {p.valor !== null && p.porSaber > 0 && <span className="mr-2">{faltaSaber(p.porSaber)}</span>}
        {p.estimado && <span>estimado</span>}
      </p>
    </div>}
    {c.valor90Dias > 0 && <>
      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm">A pagar nos próximos 90 dias</span>
        <Money value={c.valor90Dias} escala="xl" className="text-inherit" />
      </div>
      <span className="text-xs">Valores conhecidos{c.incluiEstimativas ? " · inclui estimativas" : ""}</span>
    </>}
  </Bloco>;
}

const Dia = ({ dia }: { dia: string }) =>
  <span className="mt-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-carta text-sm font-semibold tabular-nums">
    {dia.slice(8, 10)}
  </span>;

/** O que há a pagar; `porSaber` manda no "por saber", para nunca mostrar um ponto. */
function Valor({ valor, porSaber }: { valor: number | null; porSaber: number }) {
  if (valor === null && !porSaber) return null;
  if (valor === null) return <span className="font-sans text-[13px] font-normal text-tinta-2">valor por saber</span>;
  return <span className="block text-right">
    <Money value={valor} />
    {porSaber > 0 && <span className="block font-sans text-xs font-normal text-tinta-2">{faltaSaber(porSaber)}</span>}
  </span>;
}

function Data({ data: d, isAdmin }: { data: DataDoCalendario; isAdmin: boolean }) {
  const ganho = d.prazos.filter((p) => p.tipo === "renda" && (d.feito || !p.feito))
    .reduce((s, p) => s + (p.valor ?? 0), 0);
  const temValor = d.valor !== null || d.porSaber > 0;
  return <details className="py-2">
    <summary className="flex min-h-11 cursor-pointer list-none items-start gap-3">
      <Dia dia={d.dia} />
      <div className="min-w-0 flex-1">
        <Linha titulo={d.titulo}
          sub={<>{ganho > 0 && <>Mais {fmtEur(ganho)} por ano. </>}<span className="underline underline-offset-2">Ver quais</span></>}
          valor={temValor ? <Valor valor={d.valor} porSaber={d.porSaber} /> : undefined}
          etiqueta={d.estimado || d.feitos > 0 ? <span className="flex flex-wrap gap-2">
            {d.estimado && <Badge tone="futuro">estimado</Badge>}
            {d.feito ? <Badge tone="confirmado">Feito</Badge> : d.feitos > 0 && <span>{d.feitos} de {d.prazos.length} feitos</span>}
          </span> : undefined} />
      </div>
    </summary>
    <ul className="divide-y divide-regua">{d.prazos.map((p) => <li key={p.id}><Prazo prazo={p} isAdmin={isAdmin} /></li>)}</ul>
  </details>;
}

function Prazo({ prazo: p, isAdmin }: { prazo: PrazoDoAno; isAdmin: boolean }) {
  const estimado = p.estimado && !(p.pagamento && p.valor === null);
  return <div className="flex items-start gap-3 py-2">
    <Dia dia={p.dia} />
    <div className="min-w-0 flex-1">
      <Linha titulo={p.titulo} sub={p.senhorio && !p.titulo.includes(nomeProprio(p.senhorio)) ? nomeProprio(p.senhorio)
        : p.tipo === "renda" && p.valor ? `Mais ${fmtEur(p.valor)} por ano` : undefined}
        valor={p.pagamento ? <Valor valor={p.valor} porSaber={p.valor === null ? 1 : 0} /> : undefined}
        etiqueta={estimado || p.feito ? <span className="flex flex-wrap gap-2">
          {estimado && <Badge tone="futuro">estimado</Badge>}{p.feito && <Badge tone="confirmado">Feito</Badge>}
        </span> : undefined} />
      <div className="flex flex-wrap items-start gap-3">
        {isAdmin && <BotaoFeito chaves={[p.id]} feito={p.feito} />}
        {p.nota && <details className="min-w-0 text-sm text-tinta-2">
          <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
          <p className="pb-2">{p.nota}</p>
        </details>}
      </div>
    </div>
  </div>;
}
