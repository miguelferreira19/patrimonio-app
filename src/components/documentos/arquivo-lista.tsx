"use client";

// Os documentos por casa, com pesquisa e tipo. Filtra no browser: são dezenas, não milhares.
import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { cn } from "@/components/ui";
import { TIPO_DOCUMENTO_LABEL, type TipoDocumento } from "@/lib/documentos";
import { procurar, type Grupo, type Item } from "./modelo";

type Filtro = TipoDocumento | "todos";

function Tipos({ docs, ativo, escolher }: { docs: Item[]; ativo: Filtro; escolher: (t: Filtro) => void }) {
  const tipos = (Object.keys(TIPO_DOCUMENTO_LABEL) as TipoDocumento[]).filter((t) => docs.some((d) => d.tipo === t));
  return (
    <div className="sem-barra flex gap-2 overflow-x-auto py-1">
      {(["todos", ...tipos] as Filtro[]).map((t) => (
        <button key={t} type="button" onClick={() => escolher(t)} aria-pressed={ativo === t}
          className={cn("inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-semibold",
            ativo === t ? "bg-tinta text-papel" : "bg-carta text-tinta")}>
          {t === "todos" ? "Todos" : TIPO_DOCUMENTO_LABEL[t]}
          <span className="tabular-nums">{t === "todos" ? docs.length : docs.filter((d) => d.tipo === t).length}</span>
        </button>
      ))}
    </div>
  );
}

const LIGACAO = "inline-flex min-h-11 items-center [overflow-wrap:anywhere]";

/** Quase todas as casas têm um só documento: uma linha chega. As datas estão na vista da casa. */
function CasaComDocumentos({ grupo }: { grupo: Grupo }) {
  return (
    <li className={cn("flex items-center justify-between gap-x-4 py-1.5", grupo.docs.length > 1 && "flex-wrap")}>
      <h2 className="min-w-0 text-base font-semibold text-tinta">
        {grupo.href ? <Link href={grupo.href} className={cn(LIGACAO, "hover:underline")}>{grupo.nome}</Link>
          : <span className={LIGACAO}>{grupo.nome}</span>}
      </h2>
      <ul className={cn("flex flex-wrap gap-x-4", grupo.docs.length > 1 ? "min-w-0" : "max-w-[60%] shrink-0")}>
        {grupo.docs.map((d) => {
          const detalhe = [d.repetido && d.nome, d.artigo && `Artigo ${d.artigo}`].filter(Boolean).join(" · ");
          return <li key={d.path} className="min-w-0 text-[15px] text-tinta-2">
            {d.url ? <a href={d.url} title={d.nome} target="_blank" rel="noopener noreferrer" className={cn(LIGACAO, "underline underline-offset-4")}>{d.titulo}</a>
              : <span title={d.nome} className={LIGACAO}>{d.titulo} (não abriu)</span>}
            {detalhe && <p className="pb-1.5 text-xs [overflow-wrap:anywhere]">{detalhe}</p>}
          </li>;
        })}
      </ul>
    </li>
  );
}

export function ArquivoLista({ grupos }: { grupos: Grupo[] }) {
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState<Filtro>("todos");
  const docs = grupos.flatMap((g) => g.docs);
  const visiveis = procurar(grupos, q, tipo);
  const n = visiveis.reduce((s, g) => s + g.docs.length, 0);
  return (
    <div className="space-y-4">
      <label className="flex min-h-11 items-center gap-2.5 rounded-full border border-regua-forte bg-carta px-4 focus-within:ring-2 focus-within:ring-acao">
        <Search size={16} className="shrink-0 text-tinta-3" aria-hidden="true" />
        <input type="search" aria-label="Procurar documentos por título, ficheiro ou casa" value={q}
          onChange={(e) => setQ(e.target.value)} placeholder="Procurar documento ou casa"
          className="min-h-11 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-tinta-3" />
      </label>
      <Tipos docs={docs} ativo={tipo} escolher={setTipo} />
      <p role="status" className="sr-only">{n} de {docs.length} documentos</p>
      {n === 0
        ? <p className="vazio">Nenhum documento corresponde à pesquisa.</p>
        : <ul className="divide-y divide-regua rounded-[20px] bg-carta px-4">
          {visiveis.map((g) => <CasaComDocumentos key={g.chave} grupo={g} />)}
        </ul>}
    </div>
  );
}
