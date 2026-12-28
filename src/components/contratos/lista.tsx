import { Linha, Money, Pilulas } from "@/components/kit";
import { fmtDate } from "@/lib/format";
import { semPrazoRegistado } from "@/lib/portfolio/contagens";
import { chaveDoInquilino, rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { nomeCurtoDaPessoa } from "@/lib/portfolio/nomes";
import type { Snapshot } from "@/lib/portfolio/snapshot";
import type { Contract } from "@/lib/types";

const FILTROS = [["ativo", "Ativos"], ["desconhecido", "Prazos por confirmar"], ["cessado", "Cessados"], ["todos", "Todos"]] as const;
type Filtro = (typeof FILTROS)[number][0];

/** As linhas de cada filtro. Os prazos por confirmar são os de `contratosSemPrazo`. */
export function contratosPorFiltro(snap: Snapshot): Record<Filtro, Contract[]> {
  const todos = snap.ativos.flatMap((a) => a.contracts);
  return {
    ativo: todos.filter((c) => c.status === "ativo"),
    desconhecido: snap.correntes.flatMap((a) =>
      a.activeContract && semPrazoRegistado(a.activeContract) ? [a.activeContract] : []),
    cessado: todos.filter((c) => c.status !== "ativo"),
    todos,
  };
}

export const rotaDoContrato = (c: Contract) => `${rotaDoInquilino(chaveDoInquilino(c))}#contrato-${c.id}`;

function prazo(c: Contract): string {
  if (c.status !== "ativo") return c.end_date ? `cessou a ${fmtDate(c.end_date)}` : "cessado";
  if (semPrazoRegistado(c)) return "prazo por confirmar";
  return c.term_kind === "sem_termo" ? "sem termo" : `até ${fmtDate(c.expected_end_date)}`;
}

export function ListaDeContratos({ snap, estado }: { snap: Snapshot; estado?: string }) {
  const ativo: Filtro = FILTROS.find(([id]) => id === estado)?.[0] ?? "ativo";
  const porFiltro = contratosPorFiltro(snap);
  const linhas = porFiltro[ativo].map((c) => ({ c, nome: nomeCurtoDaPessoa(c.tenant_name) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
  return <>
    <Pilulas ativo={ativo} itens={FILTROS.map(([id, rotulo]) =>
      ({ id, rotulo, n: porFiltro[id].length, href: `/contratos?estado=${id}` }))} />
    {linhas.length === 0 ? <p className="vazio">Sem contratos neste filtro.</p>
      : <div className="divide-y divide-regua rounded-[20px] bg-carta px-4">
        {linhas.map(({ c, nome }) => <Linha key={c.id} href={rotaDoContrato(c)} titulo={nome}
          sub={`${snap.nomesCurtos[c.property_id]} · ${prazo(c)}`}
          valor={<><Money value={Number(c.rent)} /><span className="text-[13px] font-medium text-tinta-2"> /mês</span></>} />)}
      </div>}
  </>;
}
