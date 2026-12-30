import { Barra, Bloco, Money, Seccao } from "@/components/kit";
import { BarrasMes } from "@/components/graficos/barras-mes";
import { fmtEur, monthLabel } from "@/lib/format";
import { entradasPorMes } from "@/lib/portfolio/entradas";
import type { custosPorCategoria } from "./modelo";
import { carregarResultado } from "./resultado-load";
import { ORDENACAO, PorPredio, TabelaDeFracoes, type Ordem } from "./resultado-listas";

export default async function Resultado({ ordem: pedida }: { ordem?: string }) {
  const ordem: Ordem = pedida && Object.hasOwn(ORDENACAO, pedida) ? pedida as Ordem : "resultado";
  const { snap, raw, r, meses, fim, porque, custos, porRegistar } = await carregarResultado();
  return <div className="space-y-6">
    <Bloco tom="tinta" tamanho="heroi" rotulo="Resultado dos últimos 12 meses"
      valor={<Money value={r.totais.resultado} escala="hero" className="text-inherit text-[length:inherit] md:text-[length:inherit]" />}
      legenda={`cerca de ${fmtEur(Math.round(r.totais.resultado / 1200) * 100)} por mês, antes de IRS`}>
      <p className="text-[13px]">Dados até {monthLabel(fim)}{porque}</p>
    </Bloco>
    <Cascata renda={r.totais.renda} custos={r.totais.custos} fica={r.totais.resultado} />
    <CustosPorTipo custos={custos} porRegistar={porRegistar} />
    <Seccao titulo="Mês a mês"><BarrasMes meses={entradasPorMes(snap, raw.payments)} /></Seccao>
    <details className="text-sm text-tinta-2"><summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
      <p>De {monthLabel(meses[0])} a {monthLabel(fim)}, valores por inteiro. Os custos só são de confiar no total da carteira: uma despesa nem sempre é lançada na fração onde foi feita. Por prédio e por fração são uma atribuição contabilística. As obras contam um terço por ano, durante três anos.</p>
    </details>
    <PorPredio predios={r.predios} />
    <TabelaDeFracoes linhas={[...r.fracoes].sort(ORDENACAO[ordem])} ordem={ordem} aberta={pedida !== undefined} />
  </div>;
}

/** Só os tipos com valor; um custo por registar é uma frase, nunca um zero. */
function CustosPorTipo({ custos, porRegistar }: {
  custos: ReturnType<typeof custosPorCategoria>; porRegistar: string[];
}) {
  if (!custos.length && !porRegistar.length) return null;
  const maior = Math.max(0, ...custos.map((c) => c.valor));
  return <Seccao titulo="Custos por tipo">
    <ul className="space-y-3">{custos.map((c) => <li key={c.categoria} className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{c.nome}</span><Money value={c.valor} />
      </div>
      <Barra parte={c.valor} total={maior} tom="tinta" />
    </li>)}</ul>
    {porRegistar.map((frase) => <p key={frase} className="mt-2 text-sm text-tinta-2">{frase}</p>)}
  </Seccao>;
}

/** Renda, Custos e o que Fica, na mesma escala. Os custos são contorno: laranja é só dívida. */
function Cascata({ renda, custos, fica }: { renda: number; custos: number; fica: number }) {
  const maior = Math.max(1, renda, custos, Math.abs(fica));
  const barras = [["Renda", renda, "bg-tinta"], ["Custos", custos, "border-2 border-tinta-3"], ["Fica", fica, "bg-tinta"]] as const;
  return <Seccao titulo="Para onde vai a renda">
    <dl className="space-y-3">{barras.filter(([nome, valor]) => nome !== "Custos" || valor !== 0).map(([nome, valor, estilo]) => <div key={nome}>
      <div className="flex items-baseline justify-between gap-3">
        <dt className="text-sm font-semibold">{nome}</dt><dd><Money value={valor} escala="lg" /></dd>
      </div>
      {valor > 0 && <div aria-hidden className={`barra-cresce mt-1 h-3 rounded-[6px] ${estilo}`}
        style={{ width: `${(valor / maior) * 100}%` }} />}
    </div>)}</dl>
  </Seccao>;
}
