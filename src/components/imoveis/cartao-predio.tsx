import { Linha, Money } from "@/components/kit";
import { Badge } from "@/components/ui";
import type { ResumoPredio } from "@/lib/portfolio/imoveis";
import { selosDoPredio } from "./modelo";

export function destinoDoPredio(p: ResumoPredio): string {
  return `/imoveis/${encodeURIComponent(p.chave)}`;
}

export function CartaoPredio({ p }: { p: ResumoPredio }) {
  const fracoes = `${p.fracoes.length} ${p.fracoes.length === 1 ? "fração" : "frações"}`;
  return <div className="rounded-[20px] bg-carta px-4 py-2">
    <Linha href={destinoDoPredio(p)} titulo={p.nome} sub={fracoes}
      valor={p.renda > 0 ? <Money value={p.renda} escala="lg" /> : undefined}>
      <div className="flex flex-wrap gap-2">
        {selosDoPredio(p).map((s) => <Badge key={s.texto} tone={s.tom}>{s.texto}</Badge>)}
      </div>
    </Linha>
  </div>;
}
