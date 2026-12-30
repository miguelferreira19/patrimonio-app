"use client";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { fmtEur } from "@/lib/format";
import type { Halter } from "@/lib/portfolio/graficos";

const ORDENS = [
  { id: "diferenca", rotulo: "Em euros", valor: (h: Halter) => h.mercado - h.hoje },
  { id: "percentagem", rotulo: "Em percentagem", valor: (h: Halter) => (h.mercado > 0 ? (h.mercado - h.hoje) / h.mercado : 0) },
];
const VISIVEIS = 6;

function Escala({ hoje, mercado, maximo }: { hoje: number; mercado: number; maximo: number }) {
  const pos = (v: number) => (maximo > 0 ? (Math.max(0, v) / maximo) * 100 : 0);
  const [de, ate] = [pos(Math.min(hoje, mercado)), pos(Math.max(hoje, mercado))];
  const ponto = "absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full";
  return (
    <span aria-hidden className="relative mx-[6px] mt-2 block h-4">
      <span className="absolute inset-x-0 top-1/2 h-px bg-regua" />
      <span className="barra-cresce absolute top-1/2 -mt-px h-[2px] bg-futuro" style={{ left: `${de}%`, width: `${ate - de}%` }} />
      <span className={cn(ponto, "border-2 border-futuro bg-papel")} style={{ left: `${pos(mercado)}%` }} />
      <span className={cn(ponto, "bg-tinta")} style={{ left: `${pos(hoje)}%` }} />
    </span>
  );
}

function Item({ h, maximo, rotulo }: { h: Halter; maximo: number; rotulo: string }) {
  const corpo = (
    <>
      <span className="block text-[15px] font-semibold">{h.nome}</span>
      {h.sub && <span className="block text-[13px] text-tinta-2">{h.sub}</span>}
      <Escala hoje={h.hoje} mercado={h.mercado} maximo={maximo} />
      <span className="mt-1 flex flex-wrap justify-between gap-x-3 text-[13px] tabular-nums">
        <span>hoje {fmtEur(h.hoje)}</span>
        <span className="text-futuro">{rotulo} {fmtEur(h.mercado)}</span>
      </span>
    </>
  );
  const classe = "block min-h-11 py-3";
  return (
    <li className="border-b border-regua last:border-0">
      {h.href ? <Link href={h.href} className={cn(classe, "cartao-link")}>{corpo}</Link> : <div className={classe}>{corpo}</div>}
    </li>
  );
}

export function Halteres({ itens, rotulo = "mercado" }: { itens: Halter[]; rotulo?: string }) {
  const [ordemId, setOrdemId] = useState(ORDENS[0].id);
  const [todas, setTodas] = useState(false);
  if (!itens.length) return null;
  const ordem = ORDENS.find((o) => o.id === ordemId) ?? ORDENS[0];
  const ordenados = [...itens].sort((a, b) => ordem.valor(b) - ordem.valor(a));
  const maximo = Math.max(...itens.flatMap((h) => [h.hoje, h.mercado]));
  const pilula = "inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-[15px] font-semibold";

  return (
    <div>
      <p className="mb-1 text-xs text-tinta-2">Ordenar pela diferença</p>
      <div role="group" aria-label="Ordenar pela diferença" className="flex gap-2">
        {ORDENS.map((o) => (
          <button key={o.id} type="button" aria-pressed={o.id === ordem.id} onClick={() => setOrdemId(o.id)}
            className={cn(pilula, o.id === ordem.id ? "bg-tinta text-papel" : "bg-carta text-tinta")}>
            {o.rotulo}
          </button>
        ))}
      </div>
      <ul className="mt-2">
        {(todas ? ordenados : ordenados.slice(0, VISIVEIS)).map((h) => <Item key={h.id} h={h} maximo={maximo} rotulo={rotulo} />)}
      </ul>
      {itens.length > VISIVEIS && (
        <button type="button" aria-expanded={todas} onClick={() => setTodas(!todas)} className={cn(pilula, "mt-2 bg-carta text-tinta")}>
          {todas ? "Ver menos" : `Ver todas (${itens.length})`}
        </button>
      )}
    </div>
  );
}
