import { ESTADO_DA_FRACAO } from "@/components/imoveis/modelo";
import { Bloco, Money } from "@/components/kit";
import { monthLabel } from "@/lib/format";
import { vagaDaFracao } from "@/lib/portfolio/imoveis";
import { arredondarValor, valorDaFracao } from "@/lib/portfolio/valor";
import type { DadosFracao } from "./dados";

function estadoPorExtenso({ estado, ativo }: DadosFracao): string {
  if (estado !== "vaga") return ESTADO_DA_FRACAO[estado];
  const { desde } = vagaDaFracao(ativo);
  return desde ? `Vaga desde ${monthLabel(desde)}` : "Vaga, sem data de saída na app";
}

export function Topo({ dados: d }: { dados: DadosFracao }) {
  return <Bloco tom="neutro" tamanho="heroi" rotulo={estadoPorExtenso(d)}>
    <h1 className="font-display text-2xl font-bold leading-tight [overflow-wrap:anywhere]">{d.rotulo}</h1>
  </Bloco>;
}

/** Só o que se sabe: sem traços nem zeros. */
export function Numeros({ dados: d }: { dados: DadosFracao }) {
  const vaga = d.estado === "vaga" ? vagaDaFracao(d.ativo) : null;
  const renda = Math.round(vaga?.podiaRender ?? 0);
  const v = valorDaFracao(d.ativo);
  const valor = v ? arredondarValor(v.valor) : 0;
  if (renda <= 0 && valor <= 0) return null;
  return <div className="grid grid-cols-2 gap-2.5">
    {renda > 0 && <Bloco tom="futuro" rotulo="Podia render"
      legenda={vaga?.fonteDaRenda === "contrato" ? "por mês, pela última renda" : "por mês, pelo mercado"}
      valor={<Money value={renda} escala="xl" className="text-inherit" />} />}
    {valor > 0 && <Bloco tom="neutro" rotulo="Valor" legenda={v?.fonte === "mercado" ? "estimativa" : "valor das Finanças"}
      valor={<Money value={valor} escala="xl" className="text-inherit" />} />}
  </div>;
}
