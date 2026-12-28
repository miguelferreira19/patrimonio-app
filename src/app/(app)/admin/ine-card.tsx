"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useAction } from "@/components/forms";
import { Button, Field, Input, Select } from "@/components/ui";
import { deleteBenchmark, refreshIne, saveBenchmark } from "@/lib/actions/market";
import { fmtNum } from "@/lib/format";
import { parseAmount } from "@/lib/parse";
import type { MarketBenchmark } from "@/lib/types";

const VAZIO = {
  dicofre: "",
  parish_name: "",
  municipality: "",
  period: "",
  rent_median_m2: "",
  sale_median_m2: "",
  level: "freguesia" as "freguesia" | "concelho",
};

function DeleteBenchmarkButton({ b }: { b: MarketBenchmark }) {
  const { pending, error, run } = useAction();
  return (
    <div className="shrink-0 text-right">
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        aria-label={`Apagar benchmark ${b.dicofre}, ${b.period}`}
        onClick={() => {
          if (confirm("Apagar este benchmark?")) run(deleteBenchmark(b.id));
        }}
      >
        <Trash2 size={16} />
      </Button>
      {error && <p role="alert" className="mt-1 text-xs text-perda">{error}</p>}
    </div>
  );
}

function Manuais({ benchmarks }: { benchmarks: MarketBenchmark[] }) {
  if (benchmarks.length === 0) return <p className="text-[13px] text-tinta-2">Sem benchmarks manuais.</p>;
  const preco = (v: number | null) => (v !== null ? fmtNum(v, 2) : "n/d");
  return (
    <ul className="divide-y divide-regua">
      {benchmarks.map((b) => (
        <li key={b.id} className="flex items-center justify-between gap-3 py-2">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="text-sm font-semibold text-tinta">{b.parish_name ?? b.municipality ?? "n/d"}</p>
            <p className="text-[13px] text-tinta-2">
              {b.dicofre} · {b.period} · {b.level === "freguesia" ? "Freguesia" : "Concelho"}
            </p>
            <p className="text-[13px] text-tinta-2">
              Renda {preco(b.rent_median_m2)} €/m² · Venda {preco(b.sale_median_m2)} €/m²
            </p>
          </div>
          <DeleteBenchmarkButton b={b} />
        </li>
      ))}
    </ul>
  );
}

function BenchmarkManual() {
  const { pending, error, run } = useAction();
  const [form, setForm] = useState(VAZIO);
  const set = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));
  const campo = (k: keyof typeof VAZIO, label: string, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <Field label={label}>
      <Input {...extra} value={form[k]} onChange={(e) => set(k, e.target.value)} />
    </Field>
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    run(
      saveBenchmark({
        dicofre: form.dicofre,
        parish_name: form.parish_name || null,
        municipality: form.municipality || null,
        period: form.period,
        rent_median_m2: form.rent_median_m2 ? parseAmount(form.rent_median_m2) : null,
        sale_median_m2: form.sale_median_m2 ? parseAmount(form.sale_median_m2) : null,
        level: form.level,
        source: "manual",
      }),
      () => setForm(VAZIO),
    );
  }

  return (
    <>
      <form onSubmit={submit} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {campo("dicofre", "Código (dicofre) *", { required: true })}
        {campo("parish_name", "Freguesia")}
        {campo("municipality", "Concelho")}
        {campo("period", "Período *", { required: true, placeholder: "2026T1" })}
        {campo("rent_median_m2", "Renda €/m²", { inputMode: "decimal" })}
        {campo("sale_median_m2", "Venda €/m²", { inputMode: "decimal" })}
        <Field label="Nível">
          <Select value={form.level} onChange={(e) => set("level", e.target.value)}>
            <option value="freguesia">Freguesia</option>
            <option value="concelho">Concelho</option>
          </Select>
        </Field>
        <div className="flex items-end">
          <Button type="submit" variant="outline" disabled={pending} className="w-full">
            {pending ? "A gravar…" : "Adicionar"}
          </Button>
        </div>
      </form>
      {error && <p role="alert" className="text-sm text-perda">{error}</p>}
    </>
  );
}

export function IneCard({
  ineCount,
  inePeriods,
  manualBenchmarks,
}: {
  ineCount: number;
  inePeriods: string[];
  manualBenchmarks: MarketBenchmark[];
}) {
  const refresh = useAction();
  const [info, setInfo] = useState<string | null>(null);

  function atualizar() {
    setInfo(null);
    refresh.run(
      refreshIne().then((res) => {
        if (res.ok) setInfo(res.info ?? null);
        return res;
      }),
    );
  }

  return (
    <>
      <p className="text-sm text-tinta-2">
        Vai buscar ao INE as medianas de renda e de venda por concelho e freguesia.
      </p>
      <Button onClick={atualizar} disabled={refresh.pending}>
        {refresh.pending ? "A atualizar…" : "Atualizar do INE agora"}
      </Button>
      {info && <p role="status" className="text-sm text-tinta">{info}</p>}
      {refresh.error && <p role="alert" className="text-sm text-perda">{refresh.error}</p>}
      <details className="text-[13px] text-tinta-2">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Detalhes</summary>
        <p>
          {fmtNum(ineCount, 0)} territórios carregados. Períodos: {inePeriods.join(", ") || "n/d"}. Indicadores
          0014771 (rendas de novos contratos, 12 meses) e 0012246 (vendas), trimestrais.
        </p>
      </details>

      <h3 className="border-t border-regua pt-3 text-base font-semibold text-tinta">Benchmark manual</h3>
      <p className="text-[13px] text-tinta-2">Para freguesias sem dados do INE, ou comparáveis teus.</p>
      <BenchmarkManual />
      <Manuais benchmarks={manualBenchmarks} />
    </>
  );
}
