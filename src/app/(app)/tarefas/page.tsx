import { TarefasPorGrupo } from "@/components/inicio/a-fazer";
import { prazosDoInicio, tarefasDoInicio } from "@/components/inicio/tarefas";
import { Lede } from "@/components/kit";
import { getSession } from "@/lib/data";
import { getSnapshotComRaw } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

// A mesma fonte do "A fazer" do Início, por inteiro e por data limite: Cobrar, Prazos e Dados.
export default async function Page() {
  const [{ snap, raw }, { isAdmin }] = await Promise.all([getSnapshotComRaw(), getSession()]);
  const tarefas = tarefasDoInicio(snap, prazosDoInicio(snap, raw), isAdmin, true);
  return <div className="mx-auto w-full min-w-0 max-w-2xl space-y-5 pb-16 tabular-nums md:pb-0">
    <Lede title="Tarefas" />
    <TarefasPorGrupo tarefas={tarefas} hoje={snap.hoje} />
  </div>;
}
