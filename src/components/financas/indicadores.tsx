import { Barra, Bloco, Confianca, Linha, Money, Seccao } from "@/components/kit";
import { fmtPct, monthLabel } from "@/lib/format";
import { alavancas, emFalta, indicadores, type Alavanca, type Indicador } from "@/lib/portfolio/indicadores";
import type { Rentabilidade } from "@/lib/portfolio/rentabilidade";
import { carregarResultado } from "./resultado-load";

export default async function Indicadores({}: { isAdmin: boolean }) {
  const d = await carregarResultado({ comAnterior: true });
  const lista = indicadores({ atual: d.r, anterior: d.anterior, comparaCustos: d.comparaCustos, snap: d.snap, pagamentos: d.raw.payments });
  const ganhos = alavancas(d.snap);
  return <div className="space-y-6">
    <Heroi margem={lista[0]} fim={d.fim} porque={d.porque} />
    {d.anterior && <Comparacao atual={d.r} anterior={d.anterior} comparaCustos={d.comparaCustos}
      avisos={d.porRegistarAnterior.filter((f) => !d.porRegistar.includes(f))} />}
    <Seccao titulo="Indicadores">
      <ul className="stagger grid grid-cols-2 gap-2 lg:grid-cols-4">{lista.map((i) => <Caixa key={i.id} i={i} />)}</ul>
    </Seccao>
    {ganhos.length > 0 && <Ganhos ganhos={ganhos} />}
    <Seccao titulo="O que falta saber">
      <ul className="space-y-2 text-sm text-tinta-2">{emFalta(d.snap, d.porRegistar).map((f) => <li key={f}>{f}</li>)}</ul>
    </Seccao>
    <Detalhes />
  </div>;
}

/** Diferença entre os dois números já arredondados, para bater certo com o que se vê. */
const pontos = (valor: number, anterior: number) => Math.round(valor * 100) - Math.round(anterior * 100);

function Heroi({ margem, fim, porque }: { margem: Indicador; fim: string; porque: string }) {
  const { valor, anterior } = margem;
  const d = valor !== null && anterior !== null ? pontos(valor, anterior) : null;
  return <Bloco tom="tinta" tamanho="heroi" rotulo="De cada 100 € de renda ficam"
    valor={<Money value={valor === null ? null : Math.round(valor * 100)} escala="hero" className="text-inherit text-[length:inherit] md:text-[length:inherit]" />}
    legenda={valor === null ? `Sem rendas nos 12 meses até ${monthLabel(fim)}` : `nos 12 meses até ${monthLabel(fim)}, antes de IRS`}>
    {d !== null && <p className="text-base font-semibold">
      {d === 0 ? "o mesmo que no ano anterior" : `${d > 0 ? "mais" : "menos"} ${Math.abs(d)} € do que no ano anterior`}
    </p>}
    {porque && <p className="text-[13px]">Dados até {monthLabel(fim)}{porque}</p>}
  </Bloco>;
}

const periodo = (meses: string[]) => `${monthLabel(meses[0])} a ${monthLabel(meses.at(-1)!)}`;

const PARCELAS = [["Renda", "renda"], ["Custos", "custos"], ["Resultado", "resultado"]] as const;

function Comparacao({ atual, anterior, comparaCustos, avisos }: {
  atual: Rentabilidade; anterior: Rentabilidade; comparaCustos: boolean; avisos: string[];
}) {
  const linhas = comparaCustos ? PARCELAS : PARCELAS.slice(0, 1);
  // Uma só escala para os três pares.
  const maior = Math.max(1, ...linhas.flatMap(([, k]) => [Math.abs(atual.totais[k]), Math.abs(anterior.totais[k])]));
  // Um prejuízo não se desenha como um lucro: sem barra, o número mostra o sinal.
  const barra = (v: number, estilo: string) => v > 0 && <div aria-hidden className={`barra-cresce h-2 rounded-[4px] ${estilo}`}
    style={{ width: `${(v / maior) * 100}%` }} />;
  return <Seccao titulo="Este ano contra o anterior"
    nota={`Barra cheia: ${periodo(atual.meses)}. Contorno: ${periodo(anterior.meses)}.`}>
    <dl className="space-y-3">{linhas.map(([nome, k]) => {
      const agora = atual.totais[k], antes = anterior.totais[k];
      return <div key={k} className="space-y-1">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-sm font-semibold">{nome}</dt>
          <dd className="flex items-baseline gap-2"><Money value={agora} escala="lg" />
            {antes !== 0 && <span className="text-xs tabular-nums text-tinta-2">{fmtPct((agora - antes) / Math.abs(antes), 0, true)}</span>}
          </dd>
        </div>
        {barra(agora, "bg-tinta")}
        {barra(antes, "border border-tinta-3")}
        <p className="text-xs text-tinta-2">Antes <Money value={antes} escala="sm" /></p>
      </div>;
    })}</dl>
    {!comparaCustos && <p className="mt-3 text-sm text-tinta-2">Custos e resultado não se comparam: faltam despesas de um dos anos.</p>}
    {avisos.map((f) => <p key={f} className="mt-2 text-sm text-tinta-2">{f}</p>)}
  </Seccao>;
}

function variacao({ valor, anterior, melhor }: Indicador): string | null {
  if (valor === null || anterior === null) return null;
  const d = pontos(valor, anterior);
  if (d === 0) return "igual ao ano anterior";
  const nome = Math.abs(d) === 1 ? "ponto" : "pontos";
  return `${d > 0 ? "+" : ""}${d} ${nome}, ${(d > 0) === (melhor === "sobe") ? "melhor" : "pior"}`;
}

function Caixa({ i }: { i: Indicador }) {
  const mudou = variacao(i);
  const casas = i.id === "bruto" || i.id === "liquido" ? 1 : 0;
  return <li className="flex min-w-0 flex-col items-start gap-1 rounded-[20px] bg-carta px-3 py-3">
    <h3 className="text-sm font-semibold">{i.nome}</h3>
    <p className="font-display text-3xl font-bold leading-none tabular-nums">{fmtPct(i.valor, casas)}</p>
    {mudou && <p className="text-xs font-semibold tabular-nums">{mudou}</p>}
    <p className="text-xs text-tinta-2 [overflow-wrap:anywhere]">{i.frase}</p>
    <div className="mt-auto pt-1"><Confianca nivel={i.certeza} /></div>
  </li>;
}

function Ganhos({ ganhos }: { ganhos: Alavanca[] }) {
  const maior = Math.max(...ganhos.map((g) => g.valor));
  return <Seccao titulo="Onde ganhar mais" nota="Não se somam.">
    <ul className="stagger divide-y divide-regua">{ganhos.map((g) => <li key={g.id}>
      <Linha href={g.href} titulo={g.nome} valor={<Money value={g.valor} />}
        sub={<>{g.unidade === "por_ano" ? "por ano" : "uma vez"} · {g.detalhe} <Confianca nivel={g.certeza} /></>}>
        <Barra parte={g.valor} total={maior} tom={g.id === "divida" ? "perda" : "tinta"} />
      </Linha>
    </li>)}</ul>
  </Seccao>;
}

const DEFINICOES = [
  ["Margem", "o que sobra da renda depois dos custos (resultado operacional), antes de empréstimos e IRS. As obras contam um terço por ano."],
  ["Custos", "a parte da renda que vai em despesas, contada no total da carteira."],
  ["Cobrança", "meses de renda pagos sobre meses com contrato. Ficam fora os contratos parados e os que não pagam todos os meses."],
  ["Ocupação", "meses com contrato sobre meses possíveis, sem terrenos, vendidos, uso próprio e arrendadas sem contrato na app."],
  ["Rendimento bruto", "a renda contratada hoje, um ano inteiro, sobre o valor estimado, com a parte da família."],
  ["Rendimento líquido", "a renda de 12 meses das casas com valor, menos todos os custos da carteira, sobre o valor delas por inteiro. Não se subtrai do bruto: a base é outra."],
  ["Face ao mercado", "a renda contratada sobre a mediana do INE para contratos novos, só nas casas comparáveis."],
];

function Detalhes() {
  return <details className="text-sm text-tinta-2">
    <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
    <dl className="space-y-2">{DEFINICOES.map(([nome, texto]) => <div key={nome}>
      <dt className="inline font-semibold">{nome}: </dt><dd className="inline">{texto}</dd>
    </div>)}</dl>
    <p className="mt-2">A comparação com o ano anterior usa as casas que a família tem hoje.</p>
  </details>;
}
