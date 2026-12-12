"use client";

import { useState, type ReactNode } from "react";
import { Input } from "@/components/ui";
import { correspondeAoNome } from "./seccoes";

type Seccao = { id: string; titulo: string; linhas: Array<{ chave: string; nome: string; conteudo: ReactNode }> };

export function PesquisaDeRendas({ seccoes, vazio }: { seccoes: Seccao[]; vazio: string }) {
  const [pesquisa, setPesquisa] = useState("");
  const visiveis = seccoes.map((s) => ({ ...s, n: s.linhas.filter((l) => correspondeAoNome(l.nome, pesquisa)).length }));
  const total = visiveis.reduce((soma, s) => soma + s.n, 0);
  return <div className="min-w-0 space-y-5">
    <label className="block text-sm font-medium text-tinta-2">
      <span className="mb-1.5 block">Pesquisar por nome</span>
      <Input type="search" placeholder="Nome do inquilino" autoComplete="off" value={pesquisa}
        onChange={(evento) => setPesquisa(evento.target.value)} aria-controls="lista-de-rendas" />
    </label>
    <span className="sr-only" role="status">{total} {total === 1 ? "inquilino" : "inquilinos"}</span>
    <div id="lista-de-rendas" className="space-y-6">
      {visiveis.map((s) => <section key={s.id} id={s.id} hidden={s.n === 0} className="scroll-mt-24">
        <h2 className="mb-1 font-display text-xl font-bold text-tinta">{s.titulo} <span className="tabular-nums text-tinta-2">{s.n}</span></h2>
        <ul className="stagger divide-y divide-regua">
          {s.linhas.map((l) => <li key={l.chave} hidden={!correspondeAoNome(l.nome, pesquisa)}>{l.conteudo}</li>)}
        </ul>
      </section>)}
    </div>
    {total === 0 && <div className="vazio">{pesquisa.trim() ? "Nenhum inquilino com esse nome" : vazio}</div>}
  </div>;
}
