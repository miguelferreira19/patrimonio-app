"use client";
import { Button, Field, Input } from "@/components/ui";
import { Money } from "@/components/kit/money";
import type { ReceiptAssociation } from "@/lib/actions/gestao";
import { monthLabel, nomeProprio } from "@/lib/format";

/** A pré-visualização: só daqui se aplica, e só com motivo escrito. */
export function Plano({ plan, note, onNote, busy, onApply, onBack }: {
  plan: ReceiptAssociation[];
  note: string;
  onNote: (note: string) => void;
  busy: boolean;
  onApply: () => void;
  onBack: () => void;
}) {
  return (
    <section className="space-y-4 rounded-[20px] bg-carta p-5">
      <h2 className="font-display text-xl font-bold">
        Rever {plan.length} {plan.length === 1 ? "associação" : "associações"}
      </h2>
      <p className="text-sm text-tinta-2">Só muda o contrato e o imóvel do recibo. O resto fica igual.</p>
      <ul className="max-h-96 divide-y divide-regua overflow-auto">
        {plan.map((p) => (
          <li key={p.receipt_id} className="py-3 text-sm [overflow-wrap:anywhere]">
            {p.number} · {monthLabel(p.month)} · <Money value={p.amount} decimals={2} /> · {p.source}
            <p className="mt-1 font-semibold">Destino: {nomeProprio(p.tenant)}</p>
            {p.warnings.map((s) => (
              <p key={s} className="mt-1 text-tinta-2">{s}</p>
            ))}
          </li>
        ))}
      </ul>
      <Field label="Motivo e evidência da associação">
        <Input className="bg-papel" value={note} onChange={(e) => onNote(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || note.trim().length < 3} onClick={onApply}>
          {busy ? "A associar…" : "Confirmar associações"}
        </Button>
        <Button variant="ghost" onClick={onBack} disabled={busy}>Voltar à seleção</Button>
      </div>
    </section>
  );
}
