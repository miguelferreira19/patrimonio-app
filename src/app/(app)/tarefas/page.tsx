import { CasesPage, type CaseQuery } from "@/components/gestao/casos";
import { AFazer } from "@/components/inicio/a-fazer";
import { prazosDoInicio, tarefasDoInicio } from "@/components/inicio/tarefas";
import { getSession } from "@/lib/data";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { diarioDoInquilino } from "@/lib/portfolio/diario";
import { carregarFontesDoDiario } from "@/lib/portfolio/diario-load";

export const dynamic = "force-dynamic";

// A mesma fonte do "A fazer" do Início, por inteiro: cartas, promessas, prazos e admin.
// Os casos registados à mão continuam por baixo.
export default async function Page({ searchParams }: { searchParams: Promise<CaseQuery> }) {
  const [{ snap, raw }, { isAdmin, supabase }, q] = await Promise.all([
    getSnapshotComRaw(), getSession(), searchParams,
  ]);
  const ids = snap.correntes.flatMap((a) => a.activeContract ? [a.activeContract.id] : []);
  const diario = diarioDoInquilino(ids, await carregarFontesDoDiario(supabase, ids));
  const tarefas = tarefasDoInicio(snap, diario, prazosDoInicio(snap, raw), isAdmin, true);
  return <CasesPage q={q} topo={<AFazer tarefas={tarefas} hoje={snap.hoje} />} />;
}
