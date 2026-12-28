"use client";

// Os documentos por casa, com pesquisa e tipo. Filtra no browser: são dezenas, não milhares.
import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { cn } from "@/components/ui";
import { TIPO_DOCUMENTO_LABEL, type TipoDocumento } from "@/lib/documentos";
import { fmtDate } from "@/lib/format";
import { LinhaDocumento } from "./linha";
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

function CasaComDocumentos({ grupo }: { grupo: Grupo }) {
  return (
    <section>
      <h2 className="font-display text-lg font-bold text-tinta [overflow-wrap:anywhere]">
        {grupo.href
          ? <Link href={grupo.href} className="inline-flex min-h-11 items-center hover:underline">{grupo.nome} ›</Link>
          : <span className="inline-flex min-h-11 items-center">{grupo.nome}</span>}
      </h2>
      <ul className="divide-y divide-regua rounded-[20px] bg-carta px-4">
        {grupo.docs.map((d) => (
          <LinhaDocumento key={d.path} nome={d.nome} titulo={d.titulo} url={d.url} repetido={d.repetido}
            detalhe={[d.artigo && `Artigo ${d.artigo}`, d.atualizado && fmtDate(d.atualizado.slice(0, 10))]
              .filter(Boolean).join(" · ")} />
        ))}
      </ul>
    </section>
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
        : visiveis.map((g) => <CasaComDocumentos key={g.chave} grupo={g} />)}
    </div>
  );
}
