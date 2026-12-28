import Link from "next/link";
import { Barra, Linha, Money, Pilulas, Seccao } from "@/components/kit";
import { EmptyState, Table, Td, Th } from "@/components/ui";
import { fmtPct } from "@/lib/format";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import type { LinhaRentabilidade, PredioRentabilidade } from "@/lib/portfolio/rentabilidade";

export type Ordem = "resultado" | "renda" | "rendimento" | "vagos";
export const ORDENACAO: Record<Ordem, (a: LinhaRentabilidade, b: LinhaRentabilidade) => number> = {
  resultado: (a, b) => b.resultado - a.resultado, renda: (a, b) => b.renda - a.renda,
  rendimento: (a, b) => (b.rendimento ?? -Infinity) - (a.rendimento ?? -Infinity),
  vagos: (a, b) => b.mesesVagos - a.mesesVagos,
};
const ORDENS: Array<[Ordem, string]> = [["resultado", "Resultado"], ["renda", "Renda"], ["vagos", "Vago"], ["rendimento", "% do valor"]];
const percentagem = (v: number | null) => (v === null ? "Sem informação" : fmtPct(v, 1));
const temValores = (x: { renda: number; custos: number; resultado: number }) =>
  x.renda !== 0 || x.custos !== 0 || x.resultado !== 0;

function Escondidas({ n }: { n: number }) {
  return n > 0 ? <p className="pt-2 text-xs text-tinta-2">{n} sem renda nem custos neste período</p> : null;
}

export function PorPredio({ predios }: { predios: PredioRentabilidade[] }) {
  const visiveis = predios.filter(temValores);
  const maior = Math.max(1, ...visiveis.map((p) => p.resultado));
  return <Seccao titulo="Por prédio" valor={<span className="text-xs text-tinta-2">resultado por ano</span>}>
    {visiveis.length ? <ul className="stagger divide-y divide-regua">{visiveis.map((p) => <li key={p.chave}>
      <Linha href={`/imoveis/${encodeURIComponent(p.chave)}`} titulo={p.nome} valor={<Money value={p.resultado} />}>
        <div className="space-y-1"><span className="text-xs text-tinta-2">{p.renda ? <>Renda <Money value={p.renda} escala="sm" /></> : "Sem renda"}</span>
          <Barra parte={p.resultado} total={maior} tom="tinta" /></div>
      </Linha>
    </li>)}</ul> : <EmptyState>Sem prédios neste período.</EmptyState>}
    <Escondidas n={predios.length - visiveis.length} />
  </Seccao>;
}

/** No telemóvel é uma lista; a tabela só aparece onde cabe. */
export function TabelaDeFracoes({ linhas, ordem, aberta }: { linhas: LinhaRentabilidade[]; ordem: Ordem; aberta: boolean }) {
  // Quem ordena por "Vago" procura precisamente as que não renderam nada.
  const visiveis = linhas.filter((l) => temValores(l) || (ordem === "vagos" && l.mesesVagos > 0));
  return <details open={aberta}>
    <summary className="inline-flex min-h-11 cursor-pointer items-center font-display text-xl font-bold">Todas as frações ({visiveis.length})</summary>
    {visiveis.length ? <div className="space-y-2">
      <Pilulas ativo={ordem} itens={ORDENS.map(([id, rotulo]) => ({ id, rotulo, href: `/financas?ordem=${id}` }))} />
      <ul className="divide-y divide-regua sm:hidden">{visiveis.map((l) => <li key={l.property.id}>
        <Linha href={`/fracoes/${l.property.id}`} titulo={nomeDaFracao(l.property)} valor={<Money value={l.resultado} />}
          sub={<>{l.renda ? <>Renda <Money value={l.renda} escala="sm" /></> : "Sem renda"}{l.custos !== 0 && <> · Custos <Money value={l.custos} escala="sm" /></>} · {l.mesesPagos}/12 meses pagos
            {l.mesesVagos > 0 && ` · ${l.mesesVagos} sem contrato`}{l.rendimento !== null && ` · ${percentagem(l.rendimento)} do valor`}</>} />
      </li>)}</ul>
      <Tabela linhas={visiveis} />
    </div> : <EmptyState>Sem frações neste período.</EmptyState>}
    <Escondidas n={linhas.length - visiveis.length} />
  </details>;
}

function Tabela({ linhas }: { linhas: LinhaRentabilidade[] }) {
  return <div className="hidden max-w-full overflow-x-auto sm:block"><Table>
    <thead><tr><Th>Fração</Th>{["Renda", "Resultado", "Vago", "% do valor", "Custos"].map((n) => <Th key={n} className="text-right">{n}</Th>)}<Th>Meses pagos</Th></tr></thead>
    <tbody>{linhas.map((l) => <tr key={l.property.id}>
      <Td><Link href={`/fracoes/${l.property.id}`} className="inline-flex min-h-11 items-center">{nomeDaFracao(l.property)}</Link></Td>
      <Td className="text-right"><Money value={l.renda} /></Td>
      <Td className="text-right"><Money value={l.resultado} /></Td>
      <Td className="text-right tabular-nums">{l.mesesVagos}</Td>
      <Td className="text-right tabular-nums">{percentagem(l.rendimento)}</Td>
      <Td className="text-right">{l.custos !== 0 && <Money value={l.custos} />}</Td>
      <Td><div className="min-w-16"><Barra parte={l.mesesPagos} total={12} tom="tinta" />
        <span className="text-xs tabular-nums">{l.mesesPagos}/12</span></div></Td>
    </tr>)}</tbody>
  </Table></div>;
}
