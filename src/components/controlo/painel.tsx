import { Bloco, Lede, Pilulas, Seccao } from "@/components/kit";
import { EmptyState } from "@/components/ui";
import { JANELA_DO_CONTROLO_MESES } from "@/lib/controlo";
import type { carregarControlo } from "./carregar";
import { agruparSinais, FILTROS, listaDeSinais } from "./modelo";
import { Contas, PorInquilino } from "./emissao";
import { AvisoDoLote } from "./lote";
import Grupo from "./grupo";

export default function Painel({ dados, ver }: {
  dados: Awaited<ReturnType<typeof carregarControlo>>; ver?: string;
}) {
  const lista = listaDeSinais(dados.sinais, dados.estados, ver ?? "por_ver");
  const n = lista.contagens.por_ver;
  const grupos = agruparSinais(lista.visiveis);
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <Lede title="Controlo">Últimos {JANELA_DO_CONTROLO_MESES} meses</Lede>
    <Bloco tom="tinta" tamanho="heroi"
      rotulo={n > 0 ? (n === 1 ? "Sinal por ver" : "Sinais por ver") : undefined}
      valor={n > 0 ? n : "Nada por ver"} />
    <Pilulas ativo={lista.ativo} itens={FILTROS.map((f) => ({ ...f,
      n: lista.contagens[f.id], href: `/controlo?ver=${f.id}` }))} />
    <Seccao titulo={FILTROS.find((f) => f.id === lista.ativo)!.rotulo}>
      <AvisoDoLote key={lista.ativo}>
        {grupos.length ? <div className="stagger divide-y divide-regua">
          {grupos.map((g) => <Grupo key={g.tipo} grupo={g} estados={lista.estados} contratos={dados.contratos} />)}
        </div> : <EmptyState>Nenhum sinal nesta lista.</EmptyState>}
      </AvisoDoLote>
    </Seccao>
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Detalhes</summary>
      <div className="space-y-6 pt-2">
        <Contas emissao={dados.emissao} />
        <PorInquilino emissao={dados.emissao} contratos={dados.contratos} />
      </div>
    </details>
  </div>;
}
