"use client";

// Largar o ListaRecibos.xlsx e ver o DIFF antes de escrever (PLANO.md §11, passo 3).
//
// Nada aqui decide o que é importado: o componente lê o ficheiro, mostra o plano que o
// SERVIDOR devolveu, e no fim manda as mesmas linhas de volta. O servidor recalcula tudo.

import { useState } from "react";
import { FileUp } from "lucide-react";
import { useAction } from "@/components/forms";
import { contar } from "@/components/imoveis/modelo";
import { Seccao } from "@/components/kit";
import { Field, Select } from "@/components/ui";
import { aplicarImport, preverImport } from "@/lib/actions/importar";
import type { LinhaRecibo, PlanoDeImportacao } from "@/lib/import/plano";
import { Diff } from "./diff";
import { lerRecibos } from "./ler-recibos";

/** O input fica só escondido à vista: continua no Tab, e o anel de foco aparece na caixa. */
function ZonaDoFicheiro({ aLer, receber }: { aLer: boolean; receber: (f: File) => void }) {
  const escolher = (f: File | undefined) => {
    if (f) receber(f);
  };
  return (
    <label
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        escolher(e.dataTransfer.files?.[0]);
      }}
      className="relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[20px] border border-dashed border-regua-forte bg-carta px-4 py-8 text-center transition-colors hover:border-tinta focus-within:ring-2 focus-within:ring-tinta"
    >
      <FileUp aria-hidden size={20} strokeWidth={1.5} className="text-tinta-2" />
      <span className="text-[15px] font-medium text-tinta">
        {aLer ? "A ler o ficheiro…" : "Escolhe ou larga aqui o ficheiro"}
      </span>
      <span className="text-xs text-tinta-2">.xlsx ou .csv do Portal das Finanças</span>
      <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => escolher(e.target.files?.[0])} />
    </label>
  );
}

function useImportacao(landlordId: string) {
  const { pending, error, run } = useAction();
  const [linhas, setLinhas] = useState<LinhaRecibo[] | null>(null);
  const [plano, setPlano] = useState<PlanoDeImportacao | null>(null);
  const [aLer, setALer] = useState(false);
  const [erroLeitura, setErroLeitura] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);

  async function receber(file: File) {
    setALer(true);
    setErroLeitura(null);
    setPlano(null);
    setFeito(null);
    try {
      const lidas = await lerRecibos(file);
      setLinhas(lidas);
      const res = await preverImport(lidas);
      if (!res.ok) throw new Error(res.error);
      setPlano(res.plano ?? null);
    } catch (e) {
      setErroLeitura(e instanceof Error ? e.message : "Não consegui ler o ficheiro.");
    } finally {
      setALer(false);
    }
  }

  function importar(n: number) {
    run(aplicarImport({ landlord_id: landlordId, linhas: linhas ?? [] }), () => {
      setFeito(contar(n, "recibo importado.", "recibos importados."));
      setPlano(null);
      setLinhas(null);
    });
  }

  return { pending, error, plano, aLer, erroLeitura, feito, receber, importar, cancelar: () => setPlano(null) };
}

export function LargarFicheiro({ landlords }: { landlords: Array<{ id: string; name: string }> }) {
  const [landlordId, setLandlordId] = useState(landlords[0]?.id ?? "");
  const { pending, error, plano, aLer, erroLeitura, feito, receber, importar, cancelar } = useImportacao(landlordId);

  return (
    <Seccao titulo="Importar recibos">
      <div className="space-y-3">
        <p className="text-sm text-tinta-2">Mostra primeiro o que muda. Nada é escrito antes de confirmares.</p>
        {landlords.length > 1 && (
          <Field label="Senhorio">
            <Select value={landlordId} onChange={(e) => setLandlordId(e.target.value)}>
              {landlords.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <ZonaDoFicheiro aLer={aLer} receber={(f) => void receber(f)} />
        {erroLeitura && <p role="alert" className="text-sm text-perda">{erroLeitura}</p>}
        {error && <p role="alert" className="text-sm text-perda">{error}</p>}
        {feito && <p role="status" className="text-sm text-tinta">{feito}</p>}
        {plano && (
          <Diff
            plano={plano}
            pending={pending}
            podeImportar={!!landlordId}
            onImportar={() => importar(plano.novos.length)}
            onCancelar={cancelar}
          />
        )}
      </div>
    </Seccao>
  );
}
