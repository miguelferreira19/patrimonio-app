"use client";
import { useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { Plano } from "@/components/saude/plano";
import { LinhaRecibo } from "@/components/saude/recibo";
import { useAssociacao } from "@/components/saude/use-associacao";
import { monthLabel } from "@/lib/format";
import type { Contract, Landlord, Property, Receipt } from "@/lib/types";

const POR_PAGINA = 30;

function Paginas({ page, total, onPage }: { page: number; total: number; onPage: (p: number) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Button variant="outline" disabled={page === 0} onClick={() => onPage(page - 1)}>Anterior</Button>
      <p className="text-sm tabular-nums">Página {page + 1} de {Math.max(1, Math.ceil(total / POR_PAGINA))}</p>
      <Button variant="outline" disabled={(page + 1) * POR_PAGINA >= total} onClick={() => onPage(page + 1)}>
        Seguinte
      </Button>
    </div>
  );
}

function Escolha({ a, filtered }: { a: ReturnType<typeof useAssociacao>; filtered: Receipt[] }) {
  return <>
    <p className="text-sm text-tinta-2">
      {filtered.length} {filtered.length === 1 ? "recibo" : "recibos"} · {a.selected.length}{" "}
      {a.selected.length === 1 ? "selecionado" : "selecionados"}
    </p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={a.busy} onClick={() => a.escolherUnicas(filtered)}>
        Selecionar os que batem certo
      </Button>
      <Button disabled={a.busy || !a.selected.length} onClick={a.preview}>
        {a.busy ? "A preparar…" : "Pré-visualizar associações"}
      </Button>
    </div>
  </>;
}

export function ReceiptCorrection({
  receipts,
  contracts,
  properties,
  landlords,
}: {
  receipts: Receipt[];
  contracts: Contract[];
  properties: Property[];
  landlords: Landlord[];
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const a = useAssociacao(contracts);
  const filtered = receipts.filter((r) =>
    `${r.receipt_number} ${r.pf_contract_no} ${r.ref_month} ${monthLabel(r.ref_month)} ${landlords.find((l) => l.id === r.landlord_id)?.name} ${properties.find((p) => p.id === r.property_id)?.name}`
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  return (
    <div className="space-y-5">
      <Field label="Pesquisar número, fonte, imóvel ou mês">
        <Input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
      </Field>
      <Escolha a={a} filtered={filtered} />
      {a.error && <p role="alert" className="text-sm font-semibold text-tinta">{a.error}</p>}
      {a.plan.length > 0 && <Plano plan={a.plan} note={a.note} onNote={a.setNote} busy={a.busy} onApply={a.apply} onBack={a.voltar} />}
      <ul className="divide-y divide-regua border-y border-regua">
        {filtered.slice(page * POR_PAGINA, (page + 1) * POR_PAGINA).map((r) => (
          <LinhaRecibo key={r.id} r={r} contracts={contracts} properties={properties} landlords={landlords}
            value={a.choices[r.id] || ""} busy={a.busy} onChange={(v) => a.escolher(r.id, v)} />
        ))}
      </ul>
      <Paginas page={page} total={filtered.length} onPage={setPage} />
    </div>
  );
}
