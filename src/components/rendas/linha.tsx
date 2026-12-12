import { Iniciais, Linha, MesesEmFalta, Money } from "@/components/kit";
import { nomeProprio } from "@/lib/format";
import type { EstadoRenda, LinhaDeRenda } from "@/lib/portfolio/rendas";

const ESTADO: Record<EstadoRenda, string> = {
  em_atraso: "Em atraso", paga: "Em dia", por_receber: "Em dia", sem_informacao: "Sem informação",
};

export function LinhaDaRenda({ linha, hoje }: { linha: LinhaDeRenda; hoje: string }) {
  const atraso = linha.estado === "em_atraso";
  const nome = nomeProprio(linha.nome);
  return <Linha href={`/inquilinos/${encodeURIComponent(linha.chave)}`} tom={atraso ? "perda" : "tinta"}
    titulo={<span className="flex items-center gap-3">
      <Iniciais nome={nome} />
      <span className="min-w-0">
        <span className="block">{nome}</span>
        <span className="mt-0.5 block text-[13px] font-normal text-tinta-2">
          {linha.fracoes.length === 1 ? linha.fracoes[0] : `${linha.fracoes.length} frações`} · {ESTADO[linha.estado]}
        </span>
      </span>
    </span>}
    valor={atraso ? <Money value={linha.valorEmAtraso} escala="lg" tom="perda" /> : undefined}>
    {atraso && <MesesEmFalta meses={linha.mesesEmFalta} hoje={hoje} />}
  </Linha>;
}
