"use client";

import { useState, type ReactNode } from "react";
import { Money } from "@/components/kit/money";
import { Input } from "@/components/ui";
import { correspondeAoNome } from "./seccoes";

type Linha = { chave: string; nome: string; renda: number; atraso: number; conteudo: ReactNode };
type Seccao = { id: string; titulo: string; linhas: Linha[] };
type Visivel = Seccao & { n: number; renda: number; atraso: number };

const COR: Record<string, string> = {
  "em-atraso": "bg-perda", "em-dia": "bg-tinta", "sem-informacao": "border border-dashed border-tinta-3",
};

/** A renda por mês de cada secção; tocar numa parte (ou no nome) salta para ela. */
function BarraDasSeccoes({ seccoes }: { seccoes: Visivel[] }) {
  if (seccoes.length === 0) return null;
  return <nav aria-label="Renda por mês em cada grupo">
    <div className="flex gap-1">
      {seccoes.map((s) => <a key={s.id} href={`#${s.id}`} style={{ flexGrow: s.renda }}
        aria-label={`${s.titulo}: ${Math.round(s.renda)} € por mês`} className="flex h-11 min-w-11 basis-0 items-center">
        <span aria-hidden className={`barra-cresce block h-4 w-full rounded-[6px] ${COR[s.id] ?? "bg-tinta"}`} />
      </a>)}
    </div>
    <div className="flex flex-wrap gap-x-4">
      {seccoes.map((s) => <a key={s.id} href={`#${s.id}`} tabIndex={-1} aria-hidden
        className="flex min-h-11 items-center gap-1.5 text-xs font-semibold text-tinta-2">
        <span className={`h-3 w-3 rounded-[3px] ${COR[s.id] ?? "bg-tinta"}`} />{s.titulo}
      </a>)}
    </div>
  </nav>;
}

function Cabecalho({ s }: { s: Visivel }) {
  const atraso = s.id === "em-atraso";
  return <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
    <h2 className="font-display text-xl font-bold text-tinta">{s.titulo} <span className="tabular-nums text-tinta-2">{s.n}</span></h2>
    <p>
      <Money value={atraso ? s.atraso : s.renda} escala="lg" tom={atraso ? "perda" : "tinta"} />
      {!atraso && <span className="text-xs text-tinta-2"> por mês</span>}
    </p>
  </div>;
}

export function PesquisaDeRendas({ seccoes, vazio }: { seccoes: Seccao[]; vazio: string }) {
  const [pesquisa, setPesquisa] = useState("");
  const visiveis = seccoes.map((s): Visivel => {
    const linhas = s.linhas.filter((l) => correspondeAoNome(l.nome, pesquisa));
    return { ...s, n: linhas.length,
      renda: linhas.reduce((soma, l) => soma + l.renda, 0), atraso: linhas.reduce((soma, l) => soma + l.atraso, 0) };
  });
  const total = visiveis.reduce((soma, s) => soma + s.n, 0);
  return <div className="min-w-0 space-y-5">
    <BarraDasSeccoes seccoes={visiveis.filter((s) => s.n > 0)} />
    <label className="block text-sm font-medium text-tinta-2">
      <span className="mb-1.5 block">Pesquisar por nome</span>
      <Input type="search" placeholder="Nome do inquilino" autoComplete="off" value={pesquisa}
        onChange={(evento) => setPesquisa(evento.target.value)} aria-controls="lista-de-rendas" />
    </label>
    <span className="sr-only" role="status">{total} {total === 1 ? "inquilino" : "inquilinos"}</span>
    <div id="lista-de-rendas" className="space-y-6">
      {visiveis.map((s) => <section key={s.id} id={s.id} hidden={s.n === 0} className="scroll-mt-24">
        <Cabecalho s={s} />
        {s.id === "sem-informacao" && <p className="mb-1 text-[13px] text-tinta-2">
          As Finanças ainda não nos deram os recibos destes contratos. Não quer dizer que não pagaram.
        </p>}
        <ul className="stagger divide-y divide-regua">
          {s.linhas.map((l) => <li key={l.chave} hidden={!correspondeAoNome(l.nome, pesquisa)}>{l.conteudo}</li>)}
        </ul>
      </section>)}
    </div>
    {total === 0 && <div className="vazio">{pesquisa.trim() ? "Nenhum inquilino com esse nome" : vazio}</div>}
  </div>;
}
