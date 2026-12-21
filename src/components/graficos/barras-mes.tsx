"use client";
import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { Money } from "@/components/kit/money";
import { cn } from "@/lib/cn";
import { fmtEur, mesPorExtenso, monthLabel } from "@/lib/format";
import type { MesDeEntradas } from "@/lib/portfolio/graficos";

// De baixo para cima. `amostra` é o mesmo estilo na coluna e no painel (serve de legenda).
const SEGMENTOS = [
  { campo: "recebido", texto: "recebido", amostra: "bg-tinta" },
  { campo: "emAtraso", texto: "em atraso", amostra: "bg-perda" },
  { campo: "porReceber", texto: "por receber", amostra: "border border-tinta-3" },
  { campo: "semRecibos", texto: "sem recibos importados", amostra: "border border-dashed border-tinta-3" },
] as const;

const total = (m: MesDeEntradas) => SEGMENTOS.reduce((t, s) => t + m[s.campo], 0);

function rotulo(m: MesDeEntradas): string {
  const partes = SEGMENTOS.filter((s, i) => i === 0 || m[s.campo] > 0)
    .map((s) => `${s.texto} ${fmtEur(m[s.campo])}`);
  return `${mesPorExtenso(m.mes)} ${m.mes.slice(0, 4)}: ${partes.join(", ")}`;
}

function Painel({ m }: { m: MesDeEntradas }) {
  return (
    <div aria-live="polite" className="min-h-32">
      <p className="text-[13px] text-tinta-2">{mesPorExtenso(m.mes, true)}</p>
      <p className="mt-1"><Money value={m.recebido} escala="xl" /> <span className="text-[13px] text-tinta-2">recebido</span></p>
      <ul className="mt-2 space-y-1">
        {SEGMENTOS.slice(1).filter((s) => m[s.campo] > 0).map((s) => (
          <li key={s.campo} className="flex items-center gap-2 text-[13px]">
            <span aria-hidden className={cn("size-3 shrink-0 rounded-[3px]", s.amostra)} />
            <span className="min-w-0 flex-1 text-tinta-2">{s.texto}</span>
            <Money value={m[s.campo]} tom={s.campo === "emAtraso" ? "perda" : "tinta"} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Coluna({ m, i, maximo, ativo, escolher, teclas }: {
  m: MesDeEntradas; i: number; maximo: number; ativo: boolean;
  escolher: () => void; teclas: (e: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button type="button" aria-pressed={ativo} aria-label={rotulo(m)} tabIndex={ativo ? 0 : -1}
      onClick={escolher} onKeyDown={teclas} className="flex min-w-0 flex-1 cursor-pointer flex-col items-stretch gap-1">
      <span className={cn("flex h-36 items-end justify-center border-b border-regua transition-opacity duration-200", !ativo && "opacity-45")}>
        <span className="celula-in flex w-full max-w-8 flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px]"
          style={{ height: `${maximo > 0 ? (total(m) / maximo) * 100 : 0}%`, "--c": i } as CSSProperties}>
          {SEGMENTOS.filter((s) => m[s.campo] > 0).map((s) => (
            <span key={s.campo} className={cn("min-h-[3px] basis-0", s.amostra)} style={{ flexGrow: m[s.campo] }} />
          ))}
        </span>
      </span>
      <span aria-hidden className={cn("text-center text-xs uppercase", ativo ? "font-bold text-tinta" : "text-tinta-2")}>
        {monthLabel(m.mes, false).charAt(0)}
      </span>
    </button>
  );
}

export function BarrasMes({ meses }: { meses: MesDeEntradas[] }) {
  const [escolhido, setEscolhido] = useState<string | null>(null);
  if (!meses.length) return null;
  const achado = meses.findIndex((m) => m.mes === escolhido);
  // Por omissão, o último mês fechado: o anterior ao último da lista.
  const atual = achado >= 0 ? achado : Math.max(0, meses.length - 2);
  const maximo = Math.max(...meses.map(total));

  const teclas = (e: KeyboardEvent<HTMLButtonElement>) => {
    const passo = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    const botao = passo < 0 ? e.currentTarget.previousElementSibling : e.currentTarget.nextElementSibling;
    if (!passo || !(botao instanceof HTMLElement)) return;
    e.preventDefault();
    botao.focus();
    setEscolhido(meses[atual + passo].mes);
  };

  return (
    <div className="space-y-3">
      <Painel m={meses[atual]} />
      <div role="group" aria-label="Entradas por mês" className="flex gap-[2px] sm:gap-1">
        {meses.map((m, i) => (
          <Coluna key={m.mes} m={m} i={i} maximo={maximo} ativo={i === atual}
            escolher={() => setEscolhido(m.mes)} teclas={teclas} />
        ))}
      </div>
    </div>
  );
}
