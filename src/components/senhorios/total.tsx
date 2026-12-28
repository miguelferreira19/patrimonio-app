import { Bloco, Money } from "@/components/kit";
import type { Contas } from "./contas";

export function Parcelas({ recebido, despesas, rendaMensal, ano }: {
  recebido: number; despesas: number; rendaMensal: number; ano: string;
}) {
  const itens = [
    { nome: `Recebido em ${ano}`, valor: recebido },
    { nome: `Despesas em ${ano}`, valor: despesas },
    { nome: "Renda mensal", valor: rendaMensal },
  ].filter((i) => i.valor !== 0);
  if (itens.length === 0) return null;
  return <dl className="flex flex-wrap gap-x-6 gap-y-2">
    {itens.map((i) => <div key={i.nome}>
      <dt className="text-xs">{i.nome}</dt>
      <dd><Money value={i.valor} escala="lg" className="text-inherit" /></dd>
    </div>)}
  </dl>;
}

export function TotalDaFamilia({ familia, ano }: Pick<Contas, "familia" | "ano">) {
  const semMovimento = !familia.recebido && !familia.despesas;
  return <Bloco tom="tinta" tamanho="heroi" rotulo={semMovimento ? "Família" : `Líquido da família em ${ano}`}
    valor={semMovimento ? undefined
      : <Money value={familia.liquido} escala="hero" className="block text-[clamp(2.25rem,12vw,60px)]! text-inherit" />}
    legenda={semMovimento ? "Sem recebimentos este ano" : undefined}>
    <Parcelas {...familia} ano={ano} />
  </Bloco>;
}
