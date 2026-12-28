import { Barra, Figure, Linha, Money, Seccao } from "@/components/kit";
import { fmtPct } from "@/lib/format";
import type { Conselho } from "@/lib/portfolio/conselhos";
import type { CapacidadeDeInvestimento, ResumoDaProjecao } from "@/lib/portfolio/futuro";
import type { crescimento, serieAnual } from "@/lib/portfolio/renda";

/** Números secundários. O que está a zero não aparece. */
export function Numeros({ resumo, capacidade }: { resumo: ResumoDaProjecao; capacidade: CapacidadeDeInvestimento }) {
  const { despesas24m, liquido24m, despesasConhecidas } = capacidade;
  return (
    <ul className="divide-y divide-regua">
      {resumo.quedaContratada > 0 && <li>
        <Linha titulo="Renda que acaba sem contrato novo" sub="por mês, no fim dos 24 meses"
          valor={<Money value={resumo.quedaContratada} escala="lg" />} />
      </li>}
      {!despesasConhecidas && <li>
        <Linha titulo="Despesas estimadas" sub="faltam despesas registadas"
          valor={<Figure value="por saber" escala="lg" tom="futuro" />} />
      </li>}
      {!!despesas24m && <li>
        <Linha titulo="Despesas estimadas" sub="nos 24 meses" valor={<Money value={despesas24m} escala="lg" />} />
      </li>}
      {!!liquido24m && <li>
        <Linha titulo="O que fica" sub="antes de impostos e financiamento" valor={<Money value={liquido24m} escala="lg" />} />
      </li>}
    </ul>
  );
}

export function Sugestoes({ conselhos }: { conselhos: Conselho[] }) {
  if (conselhos.length === 0) return null;
  return (
    <Seccao titulo="Sugestões">
      <ul className="divide-y divide-regua">
        {conselhos.map((c) => (
          <li key={c.kind + (c.subject ?? "")}>
            <Linha href={c.acoes[0].href} titulo={c.titulo} etiqueta={c.acoes[0].label}
              valor={<><Money value={c.euros} escala="lg" />{c.unidade === "por_ano" && <span className="text-[13px] font-medium">/ano</span>}</>} />
            <details className="text-[13px] text-tinta-2">
              <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
              <p>{c.porque}</p>
              {c.conta && <p className="mt-1 pb-2">{c.conta}</p>}
            </details>
          </li>
        ))}
      </ul>
    </Seccao>
  );
}

export function Crescimento({ serie, cresc, anoCorrente }: {
  serie: ReturnType<typeof serieAnual>;
  cresc: ReturnType<typeof crescimento>;
  anoCorrente: number;
}) {
  const anos = serie.filter((a) => a.recebido > 0).reverse();
  if (anos.length === 0) return null;
  const maximo = Math.max(...anos.map((a) => a.recebido));
  const variacoes = new Map(cresc.porAno.map((v) => [v.ano, v.variacao]));
  // O que arredonda para zero não aparece.
  const media = cresc.cagr !== null && Math.round(cresc.cagr * 1000) !== 0 ? cresc.cagr : null;
  return (
    <Seccao titulo="A renda, ano a ano"
      valor={media !== null ? <span className="text-xs text-tinta-2">{fmtPct(media, 1)} ao ano, em média</span> : undefined}>
      <ul className="divide-y divide-regua">
        {anos.map((a) => {
          const variacao = Math.round((variacoes.get(a.ano) ?? 0) * 100);
          return (
            <li key={a.ano}>
              <Linha titulo={a.ano}
                sub={a.parcial ? (a.ano === anoCorrente ? "até agora" : "parcial") : undefined}
                valor={<Money value={a.recebido} escala="lg" />}
                etiqueta={variacao ? `${variacao > 0 ? "+" : ""}${fmtPct(variacao / 100, 0)}` : undefined}>
                <Barra parte={a.recebido} total={maximo} tom="tinta" />
              </Linha>
            </li>
          );
        })}
      </ul>
    </Seccao>
  );
}
