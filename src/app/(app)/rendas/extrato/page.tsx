// EXTRATO mês a mês (admin). Era a página Cobranças da V5; passou para aqui no plano de
// clareza (Fase 1), porque responde a "o que se passou com o contrato X no mês Y" e não a
// "quem deve". Os estados são os de todo o lado (monthcell.ts).

import Link from "next/link";
import { redirect } from "next/navigation";
import { Lede } from "@/components/kit/lede";
import { OwnerSelection, ScopeFilters, OperationalTable, TotaisDoExtrato } from "@/components/gestao/operacional";
import { buttonClass } from "@/components/ui";
import { getSession } from "@/lib/data";
import { AMBITO_LABEL } from "@/lib/gestao";
import { monthLabel } from "@/lib/format";
import { operationalData, type OperationalQuery } from "@/lib/portfolio/operacional";

export const dynamic = "force-dynamic";

export default async function Extrato({ searchParams }: { searchParams: Promise<OperationalQuery> }) {
  const [q, { isAdmin }] = await Promise.all([searchParams, getSession()]);
  if (!isAdmin) redirect("/rendas");
  const data = await operationalData(q);
  const hidden = { imovel: q.imovel ?? "" };
  if (data.scope === "proprietario" && !data.raw.landlords.some((l) => l.id === q.senhorio)) {
    return <OwnerSelection title="Extrato" q={q} landlords={data.raw.landlords} action="/rendas/extrato" hidden={hidden} />;
  }

  const excluidos = data.rows.filter((r) => r.share === null).length;

  return (
    <div className="space-y-6">
      <Link href="/rendas" className={buttonClass({ variant: "ghost" })}>Voltar a Rendas</Link>
      <Lede title="Extrato mês a mês">
        Cada linha é um contrato num mês. Abre um mês para ver os recibos e registar um pagamento recebido sem recibo.
      </Lede>
      <ScopeFilters q={q} landlords={data.raw.landlords} action="/rendas/extrato" hidden={hidden} extrato />
      <p className="text-sm text-tinta-2">
        {monthLabel(data.from)} a {monthLabel(data.to)} · {AMBITO_LABEL[data.scope]} · {data.rows.length} meses de contrato
        {excluidos > 0 ? ` · ${excluidos} fora dos totais por quota desconhecida` : ""}
      </p>
      <TotaisDoExtrato rows={data.rows} />
      <OperationalTable data={data} q={q} />
      <details className="text-sm text-tinta-2">
        <summary className="cursor-pointer text-acao">Como foram calculados os valores</summary>
        <p className="mt-3 max-w-[72ch] leading-relaxed">
          Um recibo emitido conta como renda paga. Um pagamento registado à mão substitui o recibo do mesmo mês, nunca se
          soma. A renda é ilíquida; o recebido e o valor em atraso são líquidos da retenção na fonte do recibo. O mês em
          curso fica por receber até terminar. Sem recibos da fonte (recibos suspensos ou por importar) o mês fica sem
          informação, mesmo o mês em curso.
        </p>
      </details>
    </div>
  );
}
