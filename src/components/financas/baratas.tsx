import { Bloco, Linha, Money, Seccao } from "@/components/kit";
import { EmptyState } from "@/components/ui";
import { Halteres } from "@/components/graficos/halteres";
import { fmtEur, fmtPct, monthLabel } from "@/lib/format";
import { getSnapshot, type Snapshot } from "@/lib/portfolio";
import { cartasPorFazer, ehBarata, porGanho, rendasBaratas, type RendaBarata, type RendasBaratas, type SubidaPossivel } from "@/lib/portfolio/baratas";

const euros = (v: number) => fmtEur(v, Number.isInteger(v) ? 0 : 2);
const casas = (v: number) => (Number.isInteger(v) ? 0 : 2);
const A_VISTA = 5;
const dia = (iso: string) => `${Number(iso.slice(8, 10))} ${monthLabel(iso, false)}`;

export default async function Baratas({ isAdmin }: { isAdmin: boolean }) {
  const snap = await getSnapshot();
  const r = rendasBaratas(snap);
  return <div className="space-y-6">
    <Subir {...cartasPorFazer(r.cartas, snap.insightState)} isAdmin={isAdmin} />
    <Mercado r={r} />
    <Detalhes snap={snap} />
  </div>;
}

function Subir({ porFazer, feitas, mes, isAdmin }: ReturnType<typeof cartasPorFazer> & { isAdmin: boolean }) {
  const n = porFazer.length;
  if (!n && !feitas.length) return <EmptyState>Nenhuma renda pode subir agora.</EmptyState>;
  if (!n) return <EmptyState>As cartas de subida estão todas feitas.</EmptyState>;
  const todas = porGanho(porFazer), resto = n - A_VISTA;
  const lista = (itens: SubidaPossivel[]) => <ul className="divide-y divide-regua">{itens.map((s) => <li key={s.contratoId}>
    <Subida s={s} isAdmin={isAdmin} /></li>)}</ul>;
  return <div className="space-y-3">
    <Bloco tom="tinta" rotulo={`Podes subir ${n} ${n === 1 ? "renda" : "rendas"}`}
      valor={<Money value={mes} decimals={casas(mes)} escala="hero" className="text-inherit text-[length:inherit] md:text-[length:inherit]" />}
      legenda="a mais por mês, pelo coeficiente oficial" />
    <PorConfirmar cartas={porFazer} />
    {lista(todas.slice(0, A_VISTA))}
    {resto > 0 && <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[15px] font-semibold">
        {resto === 1 ? "Ver a outra" : `Ver as outras ${resto}`}</summary>
      {lista(todas.slice(A_VISTA))}
    </details>}
    {feitas.length > 0 && <p className="text-sm text-tinta-2">{feitas.length === 1 ? "Outra carta já está feita" : `Outras ${feitas.length} cartas já estão feitas`}, fora desta conta.</p>}
  </div>;
}

/** Sem recibos recentes, a app não sabe se a renda já subiu: pedir outra subida seria errado. */
function PorConfirmar({ cartas }: { cartas: SubidaPossivel[] }) {
  const n = cartas.filter((s) => s.semRecibosDesde).length;
  if (!n) return null;
  return <p className="rounded-[20px] border border-dashed border-tinta-3 p-4 text-sm">
    <strong>{n === 1 ? "Confirma 1 renda" : `Confirma ${n} rendas`} antes de enviar a carta.</strong> São as marcadas «sem recibos»: podem já ter subido sem a app saber.
  </p>;
}

function prazoDaCarta(s: SubidaPossivel): string {
  if (s.semRecibosDesde) return `sem recibos desde ${monthLabel(s.semRecibosDesde)}: confirma antes de enviar`;
  return s.enviarAte ? `envia a carta até ${dia(s.enviarAte)}` : "envia a carta já";
}

function Subida({ s, isAdmin }: { s: SubidaPossivel; isAdmin: boolean }) {
  const ganho = Math.round((s.nova - s.renda) * 100) / 100;
  return <Linha href={isAdmin ? `/carta/${s.contratoId}` : undefined} titulo={s.nome}
    valor={<Money value={ganho} decimals={casas(ganho)} sign className="text-[length:inherit] font-bold" />}
    sub={<>{s.inquilino}<br />de {euros(s.renda)} para {euros(s.nova)}, a partir de {dia(s.desde)}
      <br /><strong>{prazoDaCarta(s)}</strong>
      {s.emAtraso && <><br /><strong className="text-perda">tem rendas em atraso</strong></>}</>} />;
}

function Mercado({ r }: { r: RendasBaratas }) {
  const comMercado = r.baratas.filter((b): b is RendaBarata & { mercado: number } => b.mercado !== null);
  const fracas = r.baratas.filter((b) => b.rendimento !== null);
  return <div className="space-y-4">
    <p className="text-base text-tinta">Com o inquilino que lá está, só podes aplicar o coeficiente. A diferença só se apanha num contrato novo.</p>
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
