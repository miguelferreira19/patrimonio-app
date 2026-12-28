import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Bloco, Lede, Linha, Pilulas, Seccao } from "@/components/kit";
import { EmptyState } from "@/components/ui";
import { FILTROS, type GrupoDaSaude, type listaDaSaude } from "./modelo";

const TEXTO = "text-[13px] text-tinta-2 [overflow-wrap:anywhere]";

function Grupo({ g }: { g: GrupoDaSaude }) {
  // Uma ocorrência só não precisa de abrir.
  if (g.linhas.length === 1) {
    const [l] = g.linhas;
    return <Linha href={l.href} titulo={g.titulo} sub={l.nome} etiqueta={g.gravidade}>
      <p className={TEXTO}>{l.detalhe}</p>
    </Linha>;
  }
  return <details className="group">
    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden">
      <span className="min-w-0">
        <span className="block text-base font-semibold text-tinta">{g.titulo}</span>
        <span className="block text-[13px] text-tinta-2">{g.gravidade}, {g.total}</span>
      </span>
      <ChevronDown aria-hidden size={20} className="shrink-0 text-tinta-2 group-open:rotate-180" />
    </summary>
    {g.comum && <p className={`${TEXTO} pb-1`}>{g.comum}</p>}
    <ul className="divide-y divide-regua">
      {g.linhas.map((l) => <li key={l.chave} className="py-1">
        {l.href
          ? <Link href={l.href} className="inline-flex min-h-11 items-center font-semibold text-tinta underline underline-offset-2 [overflow-wrap:anywhere]">{l.nome}</Link>
          : <p className="font-semibold text-tinta">{l.nome}</p>}
        {!g.comum && <p className={`${TEXTO} pb-1`}>{l.detalhe}</p>}
      </li>)}
    </ul>
  </details>;
}

export function Painel({ lista }: { lista: ReturnType<typeof listaDaSaude> }) {
  const n = lista.porResolver;
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <Lede title="Saúde dos dados" />
    <Bloco tom="tinta" tamanho="heroi" rotulo={n > 0 ? "Por resolver" : undefined} valor={n > 0 ? n : "Nada por resolver"} />
    <Pilulas ativo={lista.ativo} itens={FILTROS.map((f) => ({ ...f, n: lista.contagens[f.id] }))} />
    <Seccao titulo={FILTROS.find((f) => f.id === lista.ativo)!.rotulo}>
      {lista.grupos.length
        ? <div className="stagger divide-y divide-regua">{lista.grupos.map((g) => <Grupo key={g.kind} g={g} />)}</div>
        : <EmptyState>Nada nesta lista.</EmptyState>}
    </Seccao>
  </div>;
}
