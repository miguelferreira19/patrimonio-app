import { Bloco, Linha, Money, Seccao } from "@/components/kit";
import { EmptyState } from "@/components/ui";
import { Halteres } from "@/components/graficos/halteres";
import { fmtEur, fmtPct, monthLabel } from "@/lib/format";
import { getSnapshot, type Snapshot } from "@/lib/portfolio";
import { ehBarata, rendasBaratas, type RendaBarata, type RendasBaratas, type SubidaPossivel } from "@/lib/portfolio/baratas";

const euros = (v: number) => fmtEur(v, Number.isInteger(v) ? 0 : 2);
const A_VISTA = 4;
const dia = (iso: string) => `${Number(iso.slice(8, 10))} ${monthLabel(iso)}`;

export default async function Baratas({ isAdmin }: { isAdmin: boolean }) {
  const snap = await getSnapshot();
  const r = rendasBaratas(snap);
  return <div className="space-y-6">
    <p className="text-base text-tinta">Com o inquilino que lá está, só podes aplicar o coeficiente. A diferença só se apanha num contrato novo.</p>
    <Subir r={r} isAdmin={isAdmin} />
    <Breve r={r} isAdmin={isAdmin} />
    <Mercado r={r} />
    <Detalhes snap={snap} />
  </div>;
}

function Subir({ r, isAdmin }: { r: RendasBaratas; isAdmin: boolean }) {
  if (!r.subir.length) return <Seccao titulo="Podes subir já"><EmptyState>Nenhuma renda pode subir agora.</EmptyState></Seccao>;
  // A data é quase sempre a mesma: diz-se uma vez, e não em cada linha.
  const data = r.subir.map((s) => s.desde).sort()[0];
  const lista = (itens: SubidaPossivel[]) => <ul className="divide-y divide-regua">{itens.map((s) => <li key={s.contratoId}>
    <Subida s={s} data={data} isAdmin={isAdmin} /></li>)}</ul>;
  return <div className="space-y-3">
    <Bloco tom="tinta" rotulo="Podes subir já"
      valor={<Money value={r.subirAno} escala="hero" className="text-inherit text-[length:inherit] md:text-[length:inherit]" />}
      legenda={`por ano. ${r.subir.length} ${r.subir.length === 1 ? "renda" : "rendas"}, pelo coeficiente oficial`} />
    <p className="text-sm text-tinta-2">Com a carta enviada hoje, a renda nova vale a partir de {dia(data)}.</p>
    <PorConfirmar r={r} />
    {lista(r.subir.slice(0, A_VISTA))}
    {r.subir.length > A_VISTA && <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[15px] font-semibold">Ver as outras {r.subir.length - A_VISTA}</summary>
      {lista(r.subir.slice(A_VISTA))}
    </details>}
  </div>;
}

/** Sem recibos recentes, a app não sabe se a renda já subiu: pedir outra subida seria errado. */
function PorConfirmar({ r }: { r: RendasBaratas }) {
  const n = r.subir.filter((s) => s.semRecibosDesde).length;
  if (!n) return null;
  return <p className="rounded-[20px] border border-dashed border-tinta-3 p-4 text-sm">
    <strong>{n === 1 ? "Confirma 1 renda" : `Confirma ${n} rendas`} antes de enviar a carta.</strong> São as marcadas «sem recibos»: podem já ter subido sem a app saber.
  </p>;
}

function Breve({ r, isAdmin }: { r: RendasBaratas; isAdmin: boolean }) {
  if (!r.breve.length) return null;
  const [n, ate] = [r.breve.length, r.breve.at(-1)!.desde];
  return <details>
    <summary className="flex min-h-11 cursor-pointer items-center font-display text-lg font-bold">
      Mais {n} {n === 1 ? "pode" : "podem"} subir até {dia(ate)}</summary>
    <p className="text-sm text-tinta-2">A carta tem de chegar 30 dias antes da data de cada uma.</p>
    <ul className="divide-y divide-regua">{r.breve.map((s) => <li key={s.contratoId}><Subida s={s} data="" isAdmin={isAdmin} /></li>)}</ul>
  </details>;
}

function Subida({ s, data, isAdmin }: { s: SubidaPossivel; data: string; isAdmin: boolean }) {
  return <Linha href={isAdmin ? `/carta/${s.contratoId}` : undefined} titulo={s.nome} valor={euros(s.nova)}
    sub={<>{s.inquilino}<br />hoje {euros(s.renda)}, sem subir desde {monthLabel(s.parada)}{s.desde !== data && `, a partir de ${dia(s.desde)}`}
      {s.semRecibosDesde && <><br /><strong>sem recibos desde {monthLabel(s.semRecibosDesde)}: confirma</strong></>}</>} />;
}

function Mercado({ r }: { r: RendasBaratas }) {
  const comMercado = r.baratas.filter((b): b is RendaBarata & { mercado: number } => b.mercado !== null);
  const fracas = r.baratas.filter((b) => b.rendimento !== null);
  return <div className="space-y-4">
    <Bloco tom="futuro" rotulo="Muito abaixo do mercado"
      valor={<Money value={r.diferencaMes} escala="hero" className="text-inherit text-[length:inherit] md:text-[length:inherit]" />}
      legenda={`por mês de diferença. ${comMercado.length} de ${r.comparadas} casas comparadas`} />
    {comMercado.length > 0 && <Halteres itens={comMercado.map((b) => ({
      id: b.id, nome: b.nome, sub: b.inquilino, href: b.href, hoje: b.renda, mercado: b.mercado }))} />}
    {fracas.length > 0 && <Seccao titulo="Lojas e garagens que rendem pouco">
      <ul className="divide-y divide-regua">{fracas.map((b) => <li key={b.id}>
        <Linha href={b.href} titulo={b.nome} sub={b.inquilino} valor={<Money value={b.renda} />}>
          <p className="text-[13px] text-futuro">rende {fmtPct(b.rendimento, 1)} por ano do valor das Finanças</p>
        </Linha>
      </li>)}</ul>
    </Seccao>}
  </div>;
}

function Detalhes({ snap }: { snap: Snapshot }) {
  const ref = snap.correntes.find((a) => ehBarata(a) && a.mercado.deviation !== null && a.mercado.rentBenchmark)?.mercado.rentBenchmark
    ?? snap.correntes.find((a) => a.mercado.deviation !== null && a.mercado.rentBenchmark)?.mercado.rentBenchmark;
  return <details className="text-sm text-tinta-2">
    <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
    <div className="space-y-2">
      <p>O mercado é a mediana do INE para novos contratos no concelho{ref ? ` (por exemplo ${ref.municipality ?? ref.parish_name}, ${ref.period})` : ""}.</p>
      <p>A renda de um contrato novo pode ter limite legal quando a casa já esteve arrendada nos últimos 5 anos. Confirma antes de pedir.</p>
      <p>O INE não publica valores para lojas e garagens.</p>
      <p>Para subir é preciso carta registada com 30 dias de antecedência e um ano desde a última subida. A data da última subida é lida nos recibos.</p>
    </div>
  </details>;
}
