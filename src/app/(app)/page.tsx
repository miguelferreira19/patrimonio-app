import { BarrasMes } from "@/components/graficos/barras-mes";
import { AFazer } from "@/components/inicio/a-fazer";
import { AVigiar, EsteMes, QuantoVale, QuemDeveInicio, SemInformacao } from "@/components/inicio/resumo";
import { SemanaInicio } from "@/components/inicio/semana";
import { prazosDoInicio, tarefasDoInicio } from "@/components/inicio/tarefas";
import { Linha, Seccao } from "@/components/kit";
import { Badge } from "@/components/ui";
import { getSession } from "@/lib/data";
import { mesPorExtenso } from "@/lib/format";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { sinais } from "@/lib/portfolio/antecipar";
import { inquilinosSemInformacao } from "@/lib/portfolio/contagens";
import { entradasPorMes } from "@/lib/portfolio/entradas";
import { quemDeve } from "@/lib/portfolio/quem-deve";
import { estadoDaRecolha } from "@/lib/portfolio/recolha";
import { carregarCorridasDaRecolha } from "@/lib/portfolio/recolha-load";
import { semanaDoSnapshot } from "@/lib/portfolio/semana";
import { valorDaCarteira } from "@/lib/portfolio/valor";

export const dynamic = "force-dynamic";

const SINAIS_NO_INICIO = 5;

export default async function Inicio() {
  const { isAdmin, supabase } = await getSession();
  const [{ snap, raw }, corridas] = await Promise.all([
    getSnapshotComRaw(), carregarCorridasDaRecolha(supabase),
  ]);
  const q = quemDeve(snap);
  const recolha = estadoDaRecolha(corridas, snap.hoje);
  const mes = mesPorExtenso(snap.hoje);
  return <div data-largo className="mx-auto w-full min-w-0 max-w-2xl space-y-5 pb-16 tabular-nums md:pb-0 lg:max-w-none">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="font-display text-2xl font-bold text-tinta">{mes.charAt(0).toUpperCase() + mes.slice(1)}</h1>
      <Badge tone={recolha.tom === "perda" ? "perda" : "confirmado"}>{recolha.texto}</Badge>
    </header>
    {snap.correntes.every((a) => !a.activeContract) ? <div className="vazio">Ainda não há rendas</div> : <div className="grid min-w-0 gap-x-10 gap-y-7 lg:grid-cols-2 lg:items-start">
      <div className="min-w-0 space-y-7">
        <QuemDeveInicio q={q} hoje={snap.hoje} />
        <AFazer tarefas={tarefasDoInicio(snap, prazosDoInicio(snap, raw), isAdmin)} hoje={snap.hoje} />
      </div>
      <div className="min-w-0 space-y-7">
        <Seccao titulo="Quanto entra">
          <EsteMes q={q} />
          <BarrasMes meses={entradasPorMes(snap, raw.payments)} />
          <SemInformacao q={q} contagem={inquilinosSemInformacao(snap)} />
          <Linha href="/financas" titulo="Ver o resultado" />
        </Seccao>
        <QuantoVale v={valorDaCarteira(snap)} />
        <AVigiar sinais={sinais(snap).slice(0, SINAIS_NO_INICIO)} />
        <SemanaInicio semana={semanaDoSnapshot(snap, raw.receiptsRecentes)} />
      </div>
    </div>}
  </div>;
}
