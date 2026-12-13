import { Linha, Money, Seccao } from "@/components/kit";
import { fmtDate, monthLabel } from "@/lib/format";
import type { FichaInquilino } from "@/lib/portfolio/inquilinos";
import { nomeDaFracao } from "@/lib/portfolio/predios";

const SEM_INFORMACAO = "Sem informação";

export function FactosInquilino({ ficha, atualizacao, diaHabitual }: {
  ficha: FichaInquilino; atualizacao: string | null; diaHabitual: number | null;
}) {
  const ativos = ficha.contratos.filter((c) => c.contract.status === "ativo");
  const portal = ativos.find((c) => c.contract.purpose_label)?.contract;
  const factos: Array<{ nome: string; valor: React.ReactNode }> = [
    { nome: "Renda por mês", valor: <Money value={ficha.rendaMensal} /> },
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
