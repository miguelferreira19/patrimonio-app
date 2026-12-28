"use client";

// PREENCHER FICHAS EM LOTE (V3).
//
// Sem `area_m2` não há €/m² contra o INE, não há valor estimado e não há yield. A alternativa
// a este ecrã era abrir um formulário por fração, ~61 vezes. O que ficar em branco não é
// enviado, e portanto nunca apaga o que já lá está: dá para preencher em várias sessões.

import { useState } from "react";
import { preencherFichas } from "@/lib/actions/crud";
import { useAction } from "@/components/forms";
import { numeroParaCampo, parseAmount } from "@/lib/parse";
import { Button, Field, Input } from "@/components/ui";

export interface FichaPorPreencher {
  id: string;
  name: string;
  emFalta: string[];
  area_m2: number | null;
  typology: string | null;
  vpt: number | null;
}

type Campos = { area?: string; typology?: string; vpt?: string };
type Rascunho = Record<string, Campos>;

/** O que se envia a `preencherFichas`, e as frações com números que não se leem. */
export function payloadDasFichas(fichas: Array<{ id: string; name: string }>, rascunho: Rascunho) {
  // `parseAmount` e não `Number(s.replace(",", "."))`: o VPT copia-se da caderneta como
  // "45.230,50" ou "45.230", e a versão antiga lia o primeiro como nada (a linha sumia
  // em silêncio) e o segundo como 45,23 €.
  const ilegiveis: string[] = [];
  const payload = Object.entries(rascunho)
    .map(([id, r]) => {
      const area_m2 = r.area?.trim() ? parseAmount(r.area) : null;
      const vpt = r.vpt?.trim() ? parseAmount(r.vpt) : null;
      if ((r.area?.trim() && area_m2 === null) || (r.vpt?.trim() && vpt === null)) {
        ilegiveis.push(fichas.find((f) => f.id === id)?.name ?? id);
      }
      return { id, area_m2, typology: r.typology?.trim() || null, vpt };
    })
    .filter((f) => f.area_m2 || f.typology || f.vpt);
  return { payload, ilegiveis };
}

function Ficha({ f, set }: { f: FichaPorPreencher; set: (campo: keyof Campos, valor: string) => void }) {
  return (
    <li className="py-3">
      <p className="text-base font-semibold text-tinta [overflow-wrap:anywhere]">{f.name}</p>
      <p className="mb-2 text-[13px] text-tinta-2">Falta: {f.emFalta.join(", ")}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Field label="Área m²">
          <Input
            inputMode="decimal"
            aria-label={`Área de ${f.name}`}
            defaultValue={numeroParaCampo(f.area_m2)}
            onChange={(e) => set("area", e.target.value)}
          />
        </Field>
        <Field label="Tipologia">
          <Input
            aria-label={`Tipologia de ${f.name}`}
            placeholder="T2"
            defaultValue={f.typology ?? ""}
            onChange={(e) => set("typology", e.target.value)}
          />
        </Field>
        <Field label="VPT €">
          <Input
            inputMode="decimal"
            aria-label={`VPT de ${f.name}`}
            defaultValue={numeroParaCampo(f.vpt)}
            onChange={(e) => set("vpt", e.target.value)}
          />
        </Field>
      </div>
    </li>
  );
}

export function FichasCard({ fichas }: { fichas: FichaPorPreencher[] }) {
  const [rascunho, setRascunho] = useState<Rascunho>({});
  const { pending, error, run, setError } = useAction();

  const preenchidos = Object.values(rascunho).filter((r) =>
    [r.area, r.typology, r.vpt].some((v) => v && v.trim() !== ""),
  ).length;

  function guardar() {
    const { payload, ilegiveis } = payloadDasFichas(fichas, rascunho);
    if (ilegiveis.length > 0) {
      setError(`Valores ilegíveis em: ${ilegiveis.join(", ")}. Escreve, por exemplo, 85 ou 45.230,50.`);
      return;
    }
    run(preencherFichas(payload), () => setRascunho({}));
  }

  return (
    <>
      <p className="text-sm text-tinta-2">Dados da caderneta predial. Sem eles não há valor estimado.</p>
      <ul className="max-h-[28rem] divide-y divide-regua overflow-y-auto px-1">
        {fichas.map((f) => (
          <Ficha
            key={f.id}
            f={f}
            set={(campo, valor) => setRascunho((r) => ({ ...r, [f.id]: { ...r[f.id], [campo]: valor } }))}
          />
        ))}
      </ul>
      <details className="text-[13px] text-tinta-2">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Detalhes</summary>
        <p>A freguesia escolhe-se na ficha da fração, na lista do INE.</p>
      </details>
      <p className="text-sm text-tinta-2">Grava só o que escreveste. Um campo vazio não apaga nada.</p>
      {error && <p role="alert" className="text-sm text-perda">{error}</p>}
      <Button onClick={guardar} disabled={pending || preenchidos === 0}>
        {pending ? "A guardar…" : preenchidos === 0 ? "Guardar" : `Guardar ${preenchidos}`}
      </Button>
    </>
  );
}
