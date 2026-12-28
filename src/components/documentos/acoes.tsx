"use client";

// Apagar um ficheiro arquivado (só admin). A confirmação mostra o nome real do ficheiro.

import { Trash2 } from "lucide-react";
import { useAction } from "@/components/forms";
import { apagarDocumento } from "@/lib/actions/documentos";

export function ApagarDocumento({ path, nome }: { path: string; nome: string }) {
  const { pending, error, run } = useAction();
  return (
    <>
      <button
        type="button"
        disabled={pending}
        title="Apagar"
        aria-label={`Apagar ${nome}`}
        onClick={() => {
          if (confirm(`Apagar "${nome}"? Não há forma de recuperar.`)) void run(apagarDocumento(path));
        }}
        className="grid size-11 shrink-0 place-items-center rounded-full text-tinta-3 transition-colors hover:bg-perda-tenue hover:text-perda disabled:opacity-50"
      >
        <Trash2 size={14} strokeWidth={1.75} />
      </button>
      {error && <span className="text-xs text-perda">{error}</span>}
    </>
  );
}
