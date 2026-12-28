import Link from "next/link";
import { Pilulas, Seccao } from "@/components/kit";
import { cn } from "@/lib/cn";
import type { FiltroImoveis, OrdemImoveis, ResumoPredio } from "@/lib/portfolio/imoveis";
import { filtrarPredios } from "@/lib/portfolio/imoveis";
import { CartaoPredio, numerosDoPredio } from "./cartao-predio";
import { contar } from "./modelo";

export const ORDENS: Array<{ id: OrdemImoveis; rotulo: string }> = [
  { id: "estado", rotulo: "Problemas primeiro" }, { id: "valor", rotulo: "Valor" }, { id: "renda", rotulo: "Renda" },
  { id: "rendimento", rotulo: "Rendimento" }, { id: "nome", rotulo: "Nome" },
];

const endereco = (filtro: FiltroImoveis, ordem: OrdemImoveis) => {
  const q = new URLSearchParams({ ...(filtro !== "todos" && { f: filtro }), ...(ordem !== "estado" && { ordem }) }).toString();
  return q ? `/imoveis?${q}` : "/imoveis";
};

/** Os filtros com alguma fração lá dentro; o número conta frações, como no Início.
 *  "Podem subir" só aparece a quem chega de uma ligação que o pede. */
export function filtrosDosPredios(predios: ResumoPredio[], pedido?: string) {
  const soma = (n: (p: ResumoPredio) => number) => predios.reduce((s, p) => s + n(p), 0);
  const filtros: Array<{ id: FiltroImoveis; rotulo: string; n?: number }> = [
    { id: "todos", rotulo: "Todos" },
    { id: "atraso", rotulo: "Em atraso", n: soma((p) => p.fracoesEmAtraso) },
    { id: "vagas", rotulo: "Vagas", n: soma((p) => p.vagas) },
    { id: "baratas", rotulo: "Renda barata", n: soma((p) => p.baratas) },
    { id: "atualizavel", rotulo: "Podem subir", n: pedido === "atualizavel" ? soma((p) => p.atualizaveis) : 0 },
  ];
  const itens = filtros.filter((f) => f.n !== 0);
  return { itens, ativo: itens.find((f) => f.id === pedido)?.id ?? "todos" as const };
}

function Ordenar({ filtro, ordem }: { filtro: FiltroImoveis; ordem: OrdemImoveis }) {
  return <details key={ordem} className="relative">
    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-tinta-2">Ordenar</summary>
    <ul className="absolute right-0 z-30 w-52 rounded-[20px] border border-regua bg-elevado p-2">
      {ORDENS.map((o) => <li key={o.id}>
        <Link href={endereco(filtro, o.id)} aria-current={o.id === ordem ? "true" : undefined}
          className={cn("flex min-h-11 items-center rounded-full px-3 text-[15px]", o.id === ordem && "bg-carta font-semibold")}>{o.rotulo}</Link>
      </li>)}
    </ul>
  </details>;
}

export function ListaPredios({ predios, nomes, filtro: pedido, ordem }: {
  predios: ResumoPredio[]; nomes: Record<string, string>; filtro?: string; ordem: OrdemImoveis;
}) {
  const { itens, ativo } = filtrosDosPredios(predios, pedido);
  const lista = filtrarPredios(predios, { filtro: ativo, ordem });
  const maximo = Math.max(0, ...lista.map((p) => numerosDoPredio(p, ordem)[0]?.n ?? 0));
  return <div className="space-y-4">
    {itens.length > 1 && <Pilulas ativo={ativo} itens={itens.map((f) => ({ ...f, href: endereco(f.id, ordem) }))} />}
    <Seccao titulo={contar(lista.length, "prédio", "prédios")} valor={<Ordenar filtro={ativo} ordem={ordem} />}>
      <ul className="stagger divide-y divide-regua rounded-[20px] bg-carta px-4">
        {lista.map((p) => <li key={p.chave}><CartaoPredio p={p} nome={nomes[p.chave]} ordem={ordem} maximo={maximo} /></li>)}
      </ul>
    </Seccao>
  </div>;
}
