"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { syncContractRents } from "@/lib/actions/import";

export function SyncRentsCard() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function sync() {
    setPending(true);
    setMessage(null);
    const res = await syncContractRents();
    setPending(false);
    if (res.ok) {
      setMessage({ ok: true, text: res.info ?? "Concluído." });
      router.refresh();
    } else {
      setMessage({ ok: false, text: res.error });
    }
  }

  return (
    <>
      <p className="text-sm text-tinta-2">
        Corrige a renda dos contratos ativos quando os recibos repetem outro valor.
      </p>
      <Button onClick={sync} disabled={pending}>
        {pending ? "A sincronizar…" : "Sincronizar agora"}
      </Button>
      {message && (
        <p role="status" className={`text-sm ${message.ok ? "text-tinta" : "text-perda"}`}>
          {message.text}
        </p>
      )}
    </>
  );
}
