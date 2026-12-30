import { Money, Seccao } from "@/components/kit";
import { Badge, EmptyState, Table, Td, Th } from "@/components/ui";
import { fmtPct, nomeProprio } from "@/lib/format";
import type { AnoDoSenhorio } from "@/lib/portfolio/ano";

const CAMPOS = ["Fração", "Matriz", "Rendas", "Retenção", "Condomínio + IMI", "Taxa"];

function celulas(r: AnoDoSenhorio["anexoF"][number], nomes: Map<string, string>) {
  return [
    nomes.get(r.propertyId) ?? "Fração",
    <span key="m" className="font-mono text-xs">{[r.matriz.freguesia, r.matriz.tipo, r.matriz.artigo, r.matriz.fracaoSeccao].filter(Boolean).join("-") || "por preencher"}</span>,
    <Money key="r" value={r.grossRent} decimals={2} />,
    <Money key="w" value={r.withholding} decimals={2} />,
    <Money key="d" value={r.condominio + r.imi} decimals={2} />,
    <Badge key="t" tone="confirmado">{fmtPct(Math.min(r.reduced.eligibleRate ?? 1, r.taxaAutonoma), 0)}</Badge>,
  ];
}

export default function Anexo({ escolhido, nomes }: { escolhido: AnoDoSenhorio; nomes: Map<string, string> }) {
  const { anexoF, landlord } = escolhido;
  if (!anexoF.length) return <Seccao titulo="Anexo F, quadro 4.1"><EmptyState>Sem rendas declaradas neste ano para este senhorio.</EmptyState></Seccao>;
  const fora = escolhido.fy.grossRent - anexoF.reduce((s, r) => s + r.grossRent, 0);
  return <Seccao titulo="Anexo F, quadro 4.1" valor={<span className="text-sm tabular-nums">{anexoF.length} linhas</span>}>
    {fora >= 1 && <p className="rounded-[20px] border border-dashed border-tinta-3 p-4 text-sm">
      Faltam aqui <Money value={fora} decimals={2} /> de rendas de frações sem contrato na app.
    </p>}
    <ul className="divide-y divide-regua md:hidden">{anexoF.map((r) => <li key={r.contractId} className="py-3">
      <dl className="space-y-1 text-sm">{celulas(r, nomes).map((valor, i) => <div key={CAMPOS[i]} className="flex items-baseline justify-between gap-3">
        <dt className="shrink-0 text-tinta-3">{CAMPOS[i]}</dt><dd className="min-w-0 text-right [overflow-wrap:anywhere]">{valor}</dd>
      </div>)}</dl>
    </li>)}</ul>
    <div className="hidden md:block"><Table>
      <thead><tr>{CAMPOS.map((c, i) => <Th key={c} className={i > 1 && i < 5 ? "text-right" : undefined}>{c}</Th>)}</tr></thead>
      <tbody>{anexoF.map((r) => <tr key={r.contractId}>
        {celulas(r, nomes).map((valor, i) => <Td key={CAMPOS[i]} className={i > 1 && i < 5 ? "text-right" : undefined}>{valor}</Td>)}
      </tr>)}</tbody>
    </Table></div>
    <details className="text-sm text-tinta-2"><summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
      <p>Quota de {nomeProprio(landlord.name)} já aplicada. As rendas são o valor ilíquido do recibo; o líquido é rendas menos retenção.</p>
    </details>
  </Seccao>;
}
