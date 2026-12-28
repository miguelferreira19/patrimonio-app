"use client";

// A FAIXA (PLANO.md §5): o tempo a correr para a direita, e a altura de cada barra a valer a
// fração da renda que entrou. Usada na ficha da fração.
//
// Client pelo `useMemo` da legenda e pelo toque na célula, que abre o mês. Este ficheiro não
// decide o estado de nenhum mês, só o desenha (a verdade única vive em `lib/monthcell.ts`).

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Celula, CelulaLegenda } from "./celula";
import { Money } from "@/components/kit";
import { cn } from "@/lib/cn";
import { monthLabel } from "@/lib/format";
import type { MonthCellData } from "@/lib/monthcell";

/** Uma linha da faixa, já construída por quem a usa. */
export interface LinhaFaixa {
  id: string;
  nome: string;
  /** Segunda linha do rótulo: inquilino, tipologia, "vago desde…". */
  sub: string;
  estado: "arrendado";
  href: string;
  contractId?: string;
  celulas: MonthCellData[];
  /** Coluna da direita: `valor` em euros; `nota` é a linha de baixo. */
  valor: number | null;
  nota: string;
}

/** A coluna dos nomes. No telemóvel a faixa faz scroll para o lado (24 meses não cabem em
 *  375px) e, sem isto, o nome da fração saía do ecrã com o primeiro gesto: via-se uma
 *  linha de células sem saber de quem eram. Fica colada à esquerda, com fundo de papel
 *  para as células passarem por baixo, e mais estreita onde o ecrã é estreito. */
const NOME = "sticky left-0 z-30 w-[136px] shrink-0 bg-papel pr-1 sm:w-[240px]";

export function Faixa({
  linhas,
  meses,
  horizon,
}: {
  linhas: LinhaFaixa[];
  meses: string[];
  /** Último mês com recibos. A linha da fronteira desenha-se logo a seguir a ele. */
  horizon: string | null;
  /** Sem uso: sai quando `fracao/linha-do-tempo` deixar de a passar. */
  carteira?: MonthCellData[];
}) {
  const router = useRouter();
  // Índice do primeiro mês ALÉM da fronteira: é onde se desenha a linha vertical. -1
  // quando tudo o que está no ecrã já é conhecido.
  const iFronteira = horizon ? meses.findIndex((m) => m > horizon) : 0;

  // `minmax(0,1fr)` e não `1fr`: sem o minmax, uma célula com conteúdo largo estica a
  // coluna e desalinha a faixa toda das outras linhas.
  const grelha = { gridTemplateColumns: `repeat(${meses.length}, minmax(0, 1fr))` };

  const estados = useMemo(() => {
    const vistos = new Set<MonthCellData["status"]>();
    for (const l of linhas) for (const c of l.celulas) vistos.add(c.status);
    return (["pago", "parcial", "falta", "esclarecer", "fora", "futuro"] as const).filter((s) => vistos.has(s));
  }, [linhas]);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto">
        {/* Largura mínima para cada célula ter ~20px: o rótulo do mês ("mai") em mono de
            10px precisa de 18. A 720px fixos, 24 meses davam células de 14px e os rótulos
            colavam uns aos outros ("mjunjulago"). Abaixo disto, a faixa faz scroll. */}
        <div style={{ minWidth: Math.max(680, meses.length * 44 + 310) }}>
          {/* Eixo: o ano no PRIMEIRO mês e depois só em cada janeiro. Marcar só os
              janeiros deixava uma janela que começa em agosto com uma única etiqueta,
              "2026", em cima de doze meses que em metade são de 2025 — quem lia a faixa
              não tinha como saber onde acabava um ano e começava o outro. */}
          <div className="flex items-end gap-3 pb-1">
            <div className={NOME} />
            <div className="relative grid flex-1 gap-[2px]" style={grelha}>
              {meses.map((m, i) => (
                <span
                  key={m}
                  className={cn(
                    "text-center font-mono text-[9px] leading-none",
                    i === 0 || m.slice(5, 7) === "01" ? "font-medium text-tinta-2" : "text-tinta-3",
                  )}
                >
                  <span className="block h-3">{i === 0 || m.slice(5, 7) === "01" ? m.slice(0, 4) : ""}</span><span className="mt-1 block">{monthLabel(m, false)}</span>
                </span>
              ))}
              <Fronteira i={iFronteira} n={meses.length} rotulo />
            </div>
            <div className="w-[112px] shrink-0" />
          </div>

          <ul className="divide-y divide-regua border-y border-regua">
            {linhas.map((l) => (
              <li key={l.id} className="flex items-center gap-3 py-1.5">
                <div className={cn(NOME, "flex items-baseline gap-2")}>
                  <span aria-hidden="true" className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-tinta" />
                  <div className="min-w-0">
                    <Link
                      href={l.href}
                      className="block truncate text-[13px] font-medium text-tinta hover:text-acao hover:underline"
                    >
                      {l.nome}
                    </Link>
                    <p className="truncate text-xs text-tinta-3">{l.sub}</p>
                  </div>
                </div>

                <div className="relative grid flex-1 gap-[2px]" style={grelha}>
                  {l.celulas.map((c, ci) => (
                    <Celula key={c.month} cell={c} coluna={ci} className="h-11" label={l.nome} onClick={l.contractId ? () => router.push(`/rendas/${l.contractId}?mes=${c.month.slice(0, 7)}&voltar=${encodeURIComponent(window.location.pathname + window.location.search)}`) : undefined} />
                  ))}
                  <Fronteira i={iFronteira} n={meses.length} />
                </div>

                <div className="w-[112px] shrink-0 text-right">
                  {l.valor !== null && <Money value={l.valor} escala="sm" />}
                  <p className="text-xs text-tinta-2">{l.nota}</p>
                </div>
              </li>
            ))}
          </ul>

        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <CelulaLegenda estados={estados} />
        <p className="text-xs text-tinta-3">
          {meses.length} meses · {linhas.length} {linhas.length === 1 ? "fração" : "frações"}
          {horizon ? ` · dados até ${monthLabel(horizon)}` : " · sem recibos importados"}
        </p>
      </div>

    </div>
  );
}

/** A fronteira do conhecido, desenhada. Deixa de ser detalhe de implementação e passa a
 *  ser o elemento mais honesto da app: à direita desta linha, a app não afirma nada. */
function Fronteira({ i, n, rotulo = false }: { i: number; n: number; rotulo?: boolean }) {
  if (i < 0 || i >= n) return null;
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 z-20 border-l border-dashed border-futuro/70"
      style={{ left: `${(i / n) * 100}%` }}
    >
      {rotulo && (
        <span className="absolute -top-0.5 left-1 whitespace-nowrap text-[9px] leading-none text-futuro">
          por importar
        </span>
      )}
    </span>
  );
}
