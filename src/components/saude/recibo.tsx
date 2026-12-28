import { Field, Select } from "@/components/ui";
import { Money } from "@/components/kit/money";
import { receiptCandidates } from "@/lib/gestao";
import { fmtDate, monthLabel, nomeProprio } from "@/lib/format";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import type { Contract, Landlord, Property, Receipt } from "@/lib/types";

function Destinos({ matches, contracts, properties }: {
  matches: ReturnType<typeof receiptCandidates>; contracts: Contract[]; properties: Property[];
}) {
  return <>
    <option value="">Não associar</option>
    <optgroup label="Correspondências pelos documentos">
      {matches.map(({ contract: c, reason }) => (
        <option key={c.id} value={c.id}>{nomeProprio(c.tenant_name)} · {reason}</option>
      ))}
    </optgroup>
    <optgroup label="Todos os contratos, incluindo cessados">
      {contracts.filter((c) => !matches.some((m) => m.contract.id === c.id)).map((c) => (
        <option key={c.id} value={c.id}>
          {nomeProprio(c.tenant_name)} · {nomeDaFracao(properties.find((p) => p.id === c.property_id)!)} · {c.status}
        </option>
      ))}
    </optgroup>
  </>;
}

export function LinhaRecibo({ r, contracts, properties, landlords, value, busy, onChange }: {
  r: Receipt;
  contracts: Contract[];
  properties: Property[];
  landlords: Landlord[];
  value: string;
  busy: boolean;
  onChange: (contractId: string) => void;
}) {
  const matches = receiptCandidates(r, contracts);
  const senhorio = landlords.find((l) => l.id === r.landlord_id)?.name;
  return (
    <li className="space-y-3 py-5">
      <div className="flex justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <p className="text-base font-semibold">
            Recibo {r.receipt_number || "sem número"} · {monthLabel(r.ref_month)}
          </p>
          <p className="mt-1 text-[13px] text-tinta-2">
            {senhorio ? nomeProprio(senhorio) : r.source}{r.issue_date && ` · emissão ${fmtDate(r.issue_date)}`} · contrato no Portal{" "}
            {r.pf_contract_no || "desconhecido"}
          </p>
          <p className="mt-1 text-[13px] text-tinta-2">
            {properties.find((p) => p.id === r.property_id)?.name || "Imóvel sem associação"}
          </p>
        </div>
        <Money value={Number(r.amount)} decimals={2} />
      </div>
      <Field label="Contrato de destino">
        <Select value={value} disabled={busy} onChange={(e) => onChange(e.target.value)}>
          <Destinos matches={matches} contracts={contracts} properties={properties} />
        </Select>
      </Field>
      <p className="text-[13px] text-tinta-2">
        {matches.length === 1
          ? "Há um contrato que bate certo. Confirma o inquilino."
          : matches.length > 1
            ? "Há mais de um contrato possível. Confirma nos documentos."
            : "Nenhum contrato bate certo. Vê o recibo e a ficha do imóvel."}
      </p>
    </li>
  );
}
