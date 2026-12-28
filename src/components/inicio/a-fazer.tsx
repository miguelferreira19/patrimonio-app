import { Linha, Money, Seccao } from "@/components/kit";
import { Badge } from "@/components/ui";
import { monthLabel } from "@/lib/format";
import type { GrupoDeTarefa, TarefaDoInicio } from "./tarefas";

const GRUPOS: Array<{ id: GrupoDeTarefa; titulo: string }> = [
  { id: "cobrar", titulo: "Cobrar" }, { id: "prazos", titulo: "Prazos" }, { id: "dados", titulo: "Dados" },
];

function quando(t: TarefaDoInicio, hoje: string): string | null {
  if (t.quando || !t.dia) return t.quando ?? null;
  if (t.dia === hoje) return "Hoje";
  return `${Number(t.dia.slice(8, 10))} ${monthLabel(t.dia, t.dia.slice(0, 4) !== hoje.slice(0, 4))}`;
}

function Tarefa({ t, hoje }: { t: TarefaDoInicio; hoje: string }) {
  const prazo = quando(t, hoje);
  return <Linha href={t.href} titulo={t.titulo}
    sub={prazo || t.sub ? <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {prazo && <Badge className="shrink-0">{prazo}</Badge>}{t.sub && <span>{t.sub}</span>}
    </span> : undefined}
    valor={t.valor != null ? <span className="block text-right">
      <Money value={t.valor} escala="lg" tom={t.divida ? "perda" : "tinta"} />
      {t.unidade && <span className="block font-sans text-xs font-normal text-tinta-2">{t.unidade}</span>}
      {t.estimado && <span className="block font-sans text-xs font-normal text-futuro">estimado</span>}
    </span> : undefined} />;
}

const Lista = ({ tarefas, hoje }: { tarefas: TarefaDoInicio[]; hoje: string }) =>
  <ul className="stagger divide-y divide-regua">{tarefas.map((t) => <li key={t.id}><Tarefa t={t} hoje={hoje} /></li>)}</ul>;

/** O bloco do Início: só as mais urgentes. */
export function AFazer({ tarefas, hoje }: { tarefas: TarefaDoInicio[]; hoje: string }) {
  return <Seccao titulo="A fazer">
    {tarefas.length === 0 ? <div className="vazio">Nada urgente</div> : <Lista tarefas={tarefas} hoje={hoje} />}
    <Linha href="/tarefas" titulo="Ver todas as tarefas" />
  </Seccao>;
}

/** A página Tarefas: Cobrar, Prazos e Dados. */
export function TarefasPorGrupo({ tarefas, hoje }: { tarefas: TarefaDoInicio[]; hoje: string }) {
  if (tarefas.length === 0) return <div className="vazio">Nada por fazer</div>;
  return <>{GRUPOS.map((g) => ({ ...g, lista: tarefas.filter((t) => t.grupo === g.id) }))
    .filter((g) => g.lista.length > 0).map((g) => <Seccao key={g.id} titulo={g.titulo}
      valor={<span className="text-sm text-tinta-2">{g.lista.length}</span>}><Lista tarefas={g.lista} hoje={hoje} /></Seccao>)}</>;
}
