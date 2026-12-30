import Link from "next/link";
import { Money, Seccao } from "@/components/kit";
import { EscadaDeRenda } from "@/components/graficos/escada-renda";
import { fmtEur, fmtNum, monthLabel } from "@/lib/format";
import type { SubidaPossivel } from "@/lib/portfolio/baratas";
import type { DecisaoDeRenda, Veredito } from "@/lib/portfolio/decidir";

const A_VISTA = 5;
export const casas = (v: number) => (Number.isInteger(v) ? 0 : 2);
export const euros = (v: number) => fmtEur(v, casas(v));
export const dia = (iso: string) => `${Number(iso.slice(8, 10))} ${monthLabel(iso, false)}`;
export const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
export const RESUMO = "inline-flex min-h-11 cursor-pointer items-center text-[15px] font-semibold";

const GRUPOS: Array<{ id: Veredito; titulo: string; nota?: string }> = [
  { id: "sobe", titulo: "Sobe já" },
  { id: "confirma", titulo: "Confirma primeiro", nota: "Sem recibos recentes, podem já ter subido." },
  { id: "divida", titulo: "Resolve a dívida primeiro" },
];

export function Grupos({ linhas, isAdmin }: { linhas: DecisaoDeRenda[]; isAdmin: boolean }) {
  const aEspera = linhas.filter((l) => l.veredito === "espera");
  return <>
    {GRUPOS.map(({ id, titulo, nota }) => {
      const dele = linhas.filter((l) => l.veredito === id);
      if (!dele.length) return null;
      const soma = dele.reduce((s, l) => s + Math.round(l.ganhoMes * 100), 0) / 100;
      return <Seccao key={id} titulo={titulo} nota={nota} valor={<span className="text-sm tabular-nums">
        {contar(dele.length, "casa", "casas")} · +{euros(soma)} por mês</span>}>
        <Lista linhas={dele} casa={(l) => <Casa l={l} isAdmin={isAdmin} />} />
      </Seccao>;
    })}
    {aEspera.length > 0 && <details>
      <summary className={RESUMO}>Ainda não · {contar(aEspera.length, "casa", "casas")}</summary>
      <Lista linhas={aEspera} casa={(l) => <AEspera l={l} />} />
    </details>}
  </>;
}

function Lista({ linhas, casa }: { linhas: DecisaoDeRenda[]; casa: (l: DecisaoDeRenda) => React.ReactNode }) {
  const resto = linhas.length - A_VISTA;
  const lista = (itens: DecisaoDeRenda[]) => <ul className="divide-y divide-regua">
    {itens.map((l) => <li key={l.contratoId} className="py-3">{casa(l)}</li>)}</ul>;
  return <>
    {lista(linhas.slice(0, A_VISTA))}
    {resto > 0 && <details>
      <summary className={RESUMO}>{resto === 1 ? "Ver a outra" : `Ver as outras ${resto}`}</summary>
      {lista(linhas.slice(A_VISTA))}
    </details>}
  </>;
}

function Nome({ l }: { l: DecisaoDeRenda }) {
  return <div className="min-w-0">
    <p className="text-base font-semibold [overflow-wrap:anywhere]">{l.nome}</p>
    <p className="text-[13px] text-tinta-2">{l.inquilino}</p>
  </div>;
}

function AEspera({ l }: { l: DecisaoDeRenda }) {
  return <>
    <Nome l={l} />
    {l.desde && <p className="text-[13px]">a partir de {monthLabel(l.desde)}</p>}
  </>;
}

function prazoDaCarta(s: SubidaPossivel): string {
  if (s.semRecibosDesde) return `sem recibos desde ${monthLabel(s.semRecibosDesde)}: confirma antes de enviar`;
  return s.enviarAte ? `envia a carta até ${dia(s.enviarAte)}` : "envia a carta já";
}

function Casa({ l, isAdmin }: { l: DecisaoDeRenda; isAdmin: boolean }) {
  // `possivel` nunca desce da renda de hoje: igual a ela, não é um degrau, é falta de margem.
  const possivel = l.novoContrato?.possivel ?? 0;
  return <>
    <div className="flex items-baseline justify-between gap-3">
      <Nome l={l} />
      <Money value={l.ganhoMes} decimals={casas(l.ganhoMes)} sign escala="lg" className="shrink-0 font-bold" />
    </div>
    <EscadaDeRenda hoje={l.renda} esteAno={l.soEsteAno} maximo={l.nova} novo={possivel > l.renda ? Math.floor(possivel) : null} />
    {l.carta && <p className="mt-2 text-[13px]">
      <strong>{prazoDaCarta(l.carta)}</strong>
      {l.carta.emAtraso && <><br /><strong className="text-perda">tem rendas em atraso</strong></>}
    </p>}
    <div className="flex flex-wrap items-start gap-x-4">
      {isAdmin && l.carta && <Link href={`/carta/${l.contratoId}`}
        className="inline-flex min-h-11 items-center text-[15px] font-semibold underline">Ver a carta</Link>}
      <Contas l={l} />
    </div>
  </>;
}

/** O ganho anual depois de IRS: a taxa máxima dá o pior caso. */
export function intervalo(pior: number, melhor: number, entre: (a: string, b: string) => string): string {
  const [a, b] = [euros(Math.round(pior * 100) / 100), euros(Math.round(melhor * 100) / 100)];
  return a === b ? a : entre(a, b);
}

function contasDe(l: DecisaoDeRenda): Array<[string, string]> {
  const ano = l.coeficientes.at(-1)?.year, porAno = Math.round(l.ganhoMes * 1200) / 100;
  const [minima, maxima] = l.taxas;
  const contas: Array<[string, string | null]> = [
    ["Renda hoje", euros(l.renda)],
    [`Só com o coeficiente de ${ano}`, ano && l.soEsteAno !== null ? euros(l.soEsteAno) : null],
    ["Máximo legal", l.nova !== null ? euros(l.nova) : null],
    ["A mais por ano", euros(porAno)],
    ["Depois do IRS, por ano", intervalo(porAno * (1 - maxima), porAno * (1 - minima), (a, b) => `${a} a ${b}`)],
    ["Coeficientes usados", l.coeficientes.map((c) => `${c.year} ${fmtNum(c.coefficient, 4)}`).join(" · ") || null],
    ["Parada desde", l.parada ? monthLabel(l.parada) : null],
  ];
  return contas.filter((c): c is [string, string] => c[1] !== null);
}

function Contas({ l }: { l: DecisaoDeRenda }) {
  const vazio = l.mesesParaPagarUmVazio;
  return <details className="min-w-0 text-[13px] open:basis-full">
    <summary className={RESUMO}>Fazer as contas</summary>
    <dl className="space-y-1">{contasDe(l).map(([nome, valor]) => <div key={nome} className="flex flex-wrap justify-between gap-x-3">
      <dt className="text-tinta-2">{nome}</dt><dd className="tabular-nums">{valor}</dd>
    </div>)}</dl>
    {vazio !== null && <p className="mt-2">Um mês vazio custa {contar(vazio, "mês", "meses")} deste aumento</p>}
  </details>;
}
