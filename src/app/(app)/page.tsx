import { SemanaInicio } from "@/components/inicio/semana";
import { AFazer } from "@/components/inicio/a-fazer";
import { EmDiaESemRecibos, PrediosEmDivida, ResumoInicio } from "@/components/inicio/resumo";
import { prazosDoInicio, tarefasDoInicio } from "@/components/inicio/tarefas";
import { Badge } from "@/components/ui";
import { getSession } from "@/lib/data";
import { mesPorExtenso } from "@/lib/format";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { quemDeve } from "@/lib/portfolio/quem-deve";
import { semanaDoSnapshot } from "@/lib/portfolio/semana";
import { estadoDaRecolha } from "@/lib/portfolio/recolha";
import { carregarCorridasDaRecolha } from "@/lib/portfolio/recolha-load";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const { isAdmin, supabase } = await getSession();
  const [{ snap, raw }, corridas] = await Promise.all([
    getSnapshotComRaw(), carregarCorridasDaRecolha(supabase),
  ]);
  const q = quemDeve(snap);
  const semana = semanaDoSnapshot(snap, raw.receiptsRecentes);
  const recolha = estadoDaRecolha(corridas, snap.hoje);
  const tarefas = tarefasDoInicio(snap, prazosDoInicio(snap, raw), isAdmin);
  const mes = mesPorExtenso(snap.hoje);
  return <div className="mx-auto w-full min-w-0 max-w-2xl space-y-5 pb-16 tabular-nums md:pb-0">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="font-display text-2xl font-bold text-tinta">{mes.charAt(0).toUpperCase() + mes.slice(1)}</h1>
      <Badge tone={recolha.tom === "perda" ? "perda" : "confirmado"}>{recolha.texto}</Badge>
    </header>
    {snap.correntes.every((a) => !a.activeContract) ? <div className="vazio">Ainda não há rendas</div> : <>
      <ResumoInicio q={q} />
      <SemanaInicio semana={semana} />
      <PrediosEmDivida q={q} hoje={snap.hoje} />
      <EmDiaESemRecibos q={q} />
      <AFazer tarefas={tarefas} hoje={snap.hoje} verTodas />
    </>}
  </div>;
}
