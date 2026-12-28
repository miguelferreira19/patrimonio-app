"use client";

import { useState } from "react";
import { useAction } from "@/components/forms";
import { Button, Field, Input } from "@/components/ui";
import { saveUpdateCoefficient } from "@/lib/actions/crud";
import { fmtNum } from "@/lib/format";
import type { UpdateCoefficient } from "@/lib/types";

/** `coefficients`: os que estão em vigor (os da app mais os gravados), do mais recente. */
export function CoefficientsCard({ coefficients }: { coefficients: UpdateCoefficient[] }) {
  const { pending, error, run } = useAction();
  // O primeiro ano em falta: gravar um que já vem na app não mudava nada.
  const [year, setYear] = useState(String(coefficients[0].year + 1));
  const [coefficient, setCoefficient] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const y = Number(year);
    const c = Number(coefficient.replace(",", "."));
    if (!Number.isInteger(y) || !Number.isFinite(c) || c <= 0) return;
    run(saveUpdateCoefficient({ year: y, coefficient: c }), () => setCoefficient(""));
  }

  return (
    <>
      <p className="text-sm text-tinta-2">
        Os de 2024 a 2027 já vêm na app. Guarda aqui só os anos seguintes.
      </p>
      <form onSubmit={submit} className="grid grid-cols-1 items-end gap-2 sm:grid-cols-3">
        <Field label="Ano">
          <Input value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" />
        </Field>
        <Field label="Coeficiente">
          <Input
            value={coefficient}
            onChange={(e) => setCoefficient(e.target.value)}
            inputMode="decimal"
            placeholder="1,0256"
            required
          />
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "A gravar…" : "Guardar"}
        </Button>
      </form>
      {error && <p role="alert" className="text-sm text-perda">{error}</p>}
      <ul className="divide-y divide-regua">
        {coefficients.map((c) => (
          <li key={c.year} className="flex justify-between gap-3 py-2 text-sm">
            <span>{c.year}</span>
            <span className="font-semibold">{fmtNum(c.coefficient, 4)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
