"use client";
// O estado e as duas ações da associação de recibos: escolher, pré-visualizar, aplicar.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { previewReceiptLinks, applyReceiptLinks, type ReceiptAssociation } from "@/lib/actions/gestao";
import { receiptCandidates } from "@/lib/gestao";
import type { Contract, Receipt } from "@/lib/types";

/** As escolhas de contrato. Qualquer mudança deita fora a pré-visualização. */
function useEscolhas(contracts: Contract[]) {
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [plan, setPlan] = useState<ReceiptAssociation[]>([]);

  function escolher(receiptId: string, contractId: string) {
    setChoices({ ...choices, [receiptId]: contractId });
    setPlan([]);
  }

  function escolherUnicas(receipts: Receipt[]) {
    const next = { ...choices };
    for (const r of receipts) {
      const matches = receiptCandidates(r, contracts);
      if (matches.length === 1) next[r.id] = matches[0].contract.id;
      if (Object.values(next).filter(Boolean).length >= 500) break;
    }
    setChoices(next);
    setPlan([]);
  }

  return { choices, setChoices, plan, setPlan, escolher, escolherUnicas };
}

export function useAssociacao(contracts: Contract[]) {
  const { choices, setChoices, plan, setPlan, escolher, escolherUnicas } = useEscolhas(contracts);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const selected = Object.entries(choices).filter(([, v]) => v);

  async function preview() {
    setBusy(true);
    setError("");
    try {
      const r = await previewReceiptLinks(
        selected.map(([receipt_id, contract_id]) => ({ receipt_id, contract_id })),
      );
      if (!r.ok) setError(r.error);
      else setPlan(r.plan ?? []);
    } catch {
      setError("Não foi possível preparar a pré-visualização. Tenta novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    setBusy(true);
    setError("");
    try {
      const r = await applyReceiptLinks(plan, note);
      if (!r.ok) setError(r.error);
      else {
        setChoices({});
        setPlan([]);
        setNote("");
        router.refresh();
      }
    } catch {
      setError("A ligação foi interrompida. Atualiza a lista antes de repetir.");
    } finally {
      setBusy(false);
    }
  }

  return { choices, selected, plan, note, setNote, error, busy, escolher, escolherUnicas, preview, apply, voltar: () => setPlan([]) };
}
