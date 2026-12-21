import Link from "next/link";
import { Linha, Money, Seccao } from "@/components/kit";
import { fmtDate, fmtPct, monthLabel } from "@/lib/format";
import { ehBarata, podeSubir } from "@/lib/portfolio/baratas";
import type { FichaInquilino } from "@/lib/portfolio/inquilinos";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import type { Ativo } from "@/lib/portfolio/snapshot";
import { arredondarValor, valorDaFracao } from "@/lib/portfolio/valor";

const SEM_INFORMACAO = "Sem informação";

type Facto = { nome: string; valor: React.ReactNode };

/** A comparação com o mercado e a subida possível de um contrato. */
function factosDeMercado(a: Ativo, sufixo: string, isAdmin: boolean): Facto[] {
  const out: Facto[] = [];
  const v = valorDaFracao(a);
  if (v) out.push({ nome: `${v.fonte === "mercado" ? "A casa vale cerca de" : "Valor das Finanças"}${sufixo}`,
    valor: <Money value={arredondarValor(v.valor)} escala="lg" /> });
  const { deviation, benchmarkRentM2 } = a.mercado, area = a.property.area_m2;
  if (deviation !== null && benchmarkRentM2 && area) out.push({ nome: `Mercado para esta área${sufixo}`, valor: <>
    <Money value={benchmarkRentM2 * area} escala="lg" /> por mês
    {ehBarata(a) && <span className="block text-[13px] text-futuro">{fmtPct(-deviation)} abaixo</span>}
  </> });
  if (podeSubir(a)) out.push({ nome: `Pode subir para${sufixo}`, valor: <>
    <Money value={a.rendaAtualizavel!.suggestedRent} decimals={2} escala="lg" />
    <span className="block text-[13px] font-medium text-tinta-2">a partir de {fmtDate(a.rendaAtualizavel!.effectiveFrom)}</span>
    {isAdmin && <Link href={`/carta/${a.activeContract!.id}`}
      className="inline-flex min-h-11 items-center text-sm underline underline-offset-2">Ver carta</Link>}
  </> });
  return out;
}

export function FactosInquilino({ ficha, atualizacao, diaHabitual, ativos: fracoes = [], isAdmin = false }: {
  ficha: FichaInquilino; atualizacao: string | null; diaHabitual: number | null;
  ativos?: Ativo[]; isAdmin?: boolean;
}) {
  const ativos = ficha.contratos.filter((c) => c.contract.status === "ativo");
  const portal = ativos.find((c) => c.contract.purpose_label)?.contract;
  const factos: Facto[] = [
    { nome: "Renda por mês", valor: <Money value={ficha.rendaMensal} escala="lg" /> },
    ...fracoes.flatMap((a) => factosDeMercado(a, fracoes.length > 1 ? ` · ${nomeDaFracao(a.property)}` : "", isAdmin)),
    { nome: "Contrato desde", valor: ficha.desde ? monthLabel(ficha.desde) : SEM_INFORMACAO },
    { nome: "Última atualização", valor: atualizacao ? fmtDate(atualizacao) : SEM_INFORMACAO },
    ...(ficha.nif ? [{ nome: "NIF", valor: ficha.nif }] : []),
    ...(portal?.purpose_label ? [{ nome: "Uso", valor: portal.purpose_label.replace(/\s*\(.*\)/, "") }] : []),
    ...(portal?.withholding_regime ? [{ nome: "Retenção na fonte",
      valor: portal.withholding_regime.includes("25%") ? "25%" : "Sem retenção" }] : []),
    ...(diaHabitual === null ? [] : [{ nome: "Costuma pagar ao dia", valor: new Intl.NumberFormat("pt-PT").format(diaHabitual) }]),
  ];
  return <Seccao titulo="Contrato">
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">{factos.map((f) => <div key={f.nome} className="rounded-2xl bg-carta p-3">
      <dt className="text-xs text-tinta-2">{f.nome}</dt>
      <dd className="mt-1 font-display text-base font-bold tabular-nums">{f.valor}</dd>
    </div>)}</dl>
    <div className="mt-3 divide-y divide-regua">
      {ativos.map(({ contract, property }) => <Linha key={contract.id}
        href={`/arquivo?fracao=${property.id}`} titulo={`Contrato no arquivo · ${nomeDaFracao(property)}`}
        sub={contract.pf_contract_no} />)}
    </div>
  </Seccao>;
}
