import { Bloco, Money } from "@/components/kit";
import Link from "next/link";
import { fmtPct } from "@/lib/format";
import { arredondarValor, type ValorDoConjunto } from "@/lib/portfolio/valor";
import { contar } from "./modelo";

export function ValorTotal({ total }: { total: ValorDoConjunto }) {
  return <div className="space-y-2">
    <Bloco tom="tinta" tamanho="heroi" rotulo="As casas valem cerca de"
      valor={<Money value={arredondarValor(total.valor)} escala="hero" className="block text-[clamp(2.25rem,12vw,60px)]! lg:text-[44px]! xl:text-[60px]! text-inherit" />}
      legenda={<>estimativa{total.rendimento !== null && ` · rendimento bruto de ${fmtPct(total.rendimento, 1)} por ano`}</>} />
    <Link href="/financas?tab=valor" className="inline-flex min-h-11 items-center text-sm font-semibold text-acao">Por quanto se vendia cada casa</Link>
    <details className="rounded-[20px] bg-carta px-4 py-1 text-sm text-tinta-2">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-tinta">Detalhes</summary>
      <div className="space-y-2 pb-3">
        <p>Casas: área × preço a que se vende na zona, com a casa vazia.</p>
        {total.foraDoTotal > 0 && <p>Fora deste total: lojas, garagens e arrumos, que nas Finanças valem <Money value={arredondarValor(total.foraDoTotal)} className="text-[length:inherit]" />.</p>}
        <p>Onde a família tem menos de 50%, conta só a sua parte.</p>
        {total.rendimentoArrendadas !== null && <p>Rendimento só das arrendadas: {fmtPct(total.rendimentoArrendadas, 1)} por ano.</p>}
        {total.semValor > 0 && <p>{contar(total.semValor, "fração ficou", "frações ficaram")} sem valor: falta a área ou o valor das Finanças.</p>}
      </div>
    </details>
  </div>;
}
