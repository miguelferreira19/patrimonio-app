import { Linha, Money } from "@/components/kit";
import { Badge } from "@/components/ui";
import { fmtEur, fmtPct } from "@/lib/format";
import type { ResumoPredio } from "@/lib/portfolio/imoveis";
import { arredondarValor } from "@/lib/portfolio/valor";
import { contar, destinoDoPredio, selosDoPredio } from "./modelo";

export function CartaoPredio({ p }: { p: ResumoPredio }) {
  const { valor, rendimento } = p.valor;
  return <div className="rounded-[20px] bg-carta px-4 py-2">
    <Linha href={destinoDoPredio(p)} titulo={p.nome} sub={contar(p.fracoes.length, "fração", "frações")}
      valor={p.renda > 0 ? <span className="block text-right">
        <Money value={p.renda} escala="xl" />
        <span className="block font-sans text-xs font-medium text-tinta-2">por mês</span>
      </span> : undefined}>
      {valor > 0 && <p className="text-[13px] text-tinta-2">
        Vale cerca de {fmtEur(arredondarValor(valor))}{rendimento !== null && ` · rende ${fmtPct(rendimento, 1)} por ano`}
      </p>}
      <div className="flex flex-wrap gap-2">
        {selosDoPredio(p).map((s) => <Badge key={s.texto} tone={s.tom}>{s.texto}</Badge>)}
      </div>
    </Linha>
  </div>;
}

export function ListaTerrenos({ predios }: { predios: ResumoPredio[] }) {
  return <ul className="divide-y divide-regua rounded-[20px] bg-carta px-4">
    {predios.map((p) => <li key={p.chave}>
      <Linha href={destinoDoPredio(p)} titulo={p.nome} sub={contar(p.fracoes.length, "terreno", "terrenos")} />
    </li>)}
  </ul>;
}
