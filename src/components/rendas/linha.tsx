import { rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { Iniciais, Linha, MesesEmFalta, Money } from "@/components/kit";
import { monthLabel, nomeProprio } from "@/lib/format";
import type { LinhaDeRenda } from "@/lib/portfolio/rendas";

/** A secção já diz o estado; a linha diz o que falta saber: até quando está pago. */
function detalhe(linha: LinhaDeRenda): string | null {
  if (linha.estado === "em_atraso" || !linha.ultimoMesPago) return null;
  return `pago até ${monthLabel(linha.ultimoMesPago)}`;
}

export function LinhaDaRenda({ linha, hoje }: { linha: LinhaDeRenda; hoje: string }) {
  const atraso = linha.estado === "em_atraso";
  const nome = nomeProprio(linha.nome);
  return <Linha href={rotaDoInquilino(linha.chave)} tom={atraso ? "perda" : "tinta"}
    titulo={<span className="flex items-center gap-3">
      <Iniciais nome={nome} />
      <span className="min-w-0">
        <span className="block">{nome}</span>
        <span className="mt-0.5 block text-[13px] font-normal text-tinta-2">
          {[linha.fracoes.length === 1 ? linha.fracoes[0] : `${linha.fracoes.length} frações`, detalhe(linha)]
            .filter(Boolean).join(" · ")}
        </span>
      </span>
    </span>}
    valor={atraso ? <Money value={linha.valorEmAtraso} escala="lg" tom="perda" />
      : <><Money value={linha.rendaMensal} escala="lg" /><span className="text-xs font-normal text-tinta-2"> /mês</span></>}>
    {atraso && <MesesEmFalta meses={linha.mesesEmFalta} hoje={hoje} />}
  </Linha>;
}
