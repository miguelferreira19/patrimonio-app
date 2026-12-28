import { Bloco, Linha, Money, Seccao } from "@/components/kit";
import { Cascata, type Degrau } from "@/components/ano/cascata";
import type { AnoDoSenhorio, DadosDoAno } from "@/lib/portfolio/ano";
import { despesasPorConhecer, totalDaFamilia, type DespesaEmFalta } from "@/lib/portfolio/poupanca";
import { EXPENSE_CATEGORY_LABEL, type ExpenseCategory } from "@/lib/types";

type Props = {
  lista: AnoDoSenhorio[]; escolhido?: AnoDoSenhorio; ano: number; anoCorrente: number;
  faltam: DespesaEmFalta[]; nomes: Map<string, string>;
  porAtribuir?: DadosDoAno["porAtribuir"];
};

const regimesIguais = (fy: AnoDoSenhorio["fy"]) => Math.abs(fy.autonomousTax - fy.englobedTax) < 1;

export default function Resumo({ lista, escolhido, ano, anoCorrente, faltam, nomes, porAtribuir }: Props) {
  const t = totalDaFamilia(lista);
  const sobra = t.liquido - t.imposto;
  const porConhecer = despesasPorConhecer(t.dedutiveis, t.despesasAnoAnterior, ano, anoCorrente);
  const regime = !escolhido ? "Soma do imposto de cada senhorio"
    : regimesIguais(escolhido.fy) ? "Igual nos dois regimes"
    : escolhido.fy.bestRegime === "autonoma" ? "Taxa autónoma" : "Englobamento";
  // O que está a zero não se escreve: com despesas por chegar, "0 €" parecia uma conta fechada.
  const degraus = ([
    { label: "Rendas documentadas", valor: t.rendas, tipo: "entrada" },
    { label: "Despesas dedutíveis", valor: t.dedutiveis, tipo: "saida" },
    { label: "Rendimento líquido predial", valor: t.liquido, tipo: "saldo" },
    { label: "Imposto", valor: t.imposto, tipo: "saida" },
    { label: "Sobra depois de imposto", valor: sobra, tipo: "saldo" },
  ] satisfies Degrau[]).filter((d) => d.tipo !== "saida" || d.valor !== 0);
  const aviso = porConhecer && <PorConhecer ano={ano} conhecidas={t.dedutiveis} anteriores={t.despesasAnoAnterior}
    faltam={faltam} nomes={nomes} />;
  const semData = t.semData >= 1 && <Bloco tom="neutro" rotulo={`Rendas de ${ano} fora destas contas`}
    valor={<Money value={t.semData} escala="xl" />} legenda="Os recibos não têm data de emissão, e o IRS conta por essa data." />;
  const semTitular = porAtribuir && porAtribuir.semTitular >= 1 && <Bloco tom="neutro" rotulo="Rendas sem senhorio, fora destas contas"
    valor={<Money value={porAtribuir.semTitular} escala="xl" />} legenda="Falta dizer de quem é a fração." />;
  if (t.rendas === 0) return <div className="space-y-3"><p className="vazio">{escolhido ? `Sem rendas em nome deste senhorio em ${ano}.` : semData || semTitular ? `Sem rendas nestas contas em ${ano}.` : `Sem recibos de ${ano}.`}</p>{semData}{semTitular}{aviso}</div>;
  return <div className="space-y-3">
    <Bloco tom="tinta" tamanho="heroi" rotulo="Depois do imposto"
      valor={<Money value={sobra} escala="hero" className="text-inherit text-[length:inherit] md:text-[length:inherit]" />}
      legenda={t.dedutiveis === 0 && !porConhecer ? `Sem despesas dedutíveis registadas em ${ano}` : undefined} />
    <div className="grid gap-3 sm:grid-cols-2">
      <Bloco tom="neutro" rotulo="Rendas ilíquidas" valor={<Money value={t.rendas} escala="xl" />} />
      <Bloco tom="futuro" rotulo="Imposto estimado" valor={<Money value={t.imposto} escala="xl" className="text-inherit" />}
        legenda={porConhecer && t.imposto > 0 ? `${regime}. ${semData ? "Ainda faltam despesas e rendas." : "Vai descer quando as despesas chegarem."}` : regime} />
    </div>
    {semData}
    {aviso}
    {semTitular}
    <Seccao titulo="Como o dinheiro do ano se decompõe"><Cascata degraus={degraus} /></Seccao>
    <Contas lista={lista} escolhido={escolhido} deOutros={porAtribuir?.parteDeOutros ?? 0} />
  </div>;
}

function PorConhecer({ ano, conhecidas, anteriores, faltam, nomes }: {
  ano: number; conhecidas: number; anteriores: number; faltam: DespesaEmFalta[]; nomes: Map<string, string>;
}) {
  return <Bloco tom="futuro" rotulo={`Despesas dedutíveis de ${ano} ainda por conhecer`}
    legenda={<>
      {conhecidas > 0 && <>Já se conhecem <Money value={conhecidas} className="text-inherit" />. </>}
      Em {ano - 1} foram <Money value={anteriores} className="text-inherit" />.
    </>}>
    {faltam.length > 0 && <details className="text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
      <p>Só IMI, condomínio e seguros. Os seguros não descontam no IRS.</p>
      <ul className="divide-y divide-regua">{faltam.map((l) => <li key={`${l.propertyId}:${l.categoria}`}>
        <Linha href={`/fracoes/${l.propertyId}`} titulo={nomes.get(l.propertyId) ?? "Fração"}
          sub={`${EXPENSE_CATEGORY_LABEL[l.categoria as ExpenseCategory] ?? l.categoria} · ${ano}, por conhecer`}
          valor={<Money value={l.valorAnterior} />} etiqueta={`Valor de ${ano - 1}`} />
      </li>)}</ul>
    </details>}
  </Bloco>;
}

function Contas({ lista, escolhido, deOutros }: { lista: AnoDoSenhorio[]; escolhido?: AnoDoSenhorio; deOutros: number }) {
  const t = totalDaFamilia(lista);
  const fy = escolhido?.fy;
  return <details className="text-sm text-tinta-2">
    <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
    <div className="space-y-2 pb-3">
      <p>Recibos emitidos no ano, ilíquidos. Despesas dedutíveis registadas. Imposto antes de abater a retenção, com escalões de {lista[0].fy.bracketsYear}.</p>
      <p>Retenção na fonte: <Money value={t.retencao} />.</p>
      {Math.abs(t.rendas - t.dedutiveis - t.liquido) >= 1 && <p>Quem teve mais despesas do que rendas conta como zero.</p>}
      {t.aDocumentar > 0 && <p>Despesas a documentar, fora desta conta: <Money value={t.aDocumentar} />.</p>}
      {deOutros >= 1 && <p>Rendas da parte que não está em nome de nenhum senhorio da app, fora desta conta: <Money value={deOutros} />.</p>}
      {fy && <p>Autónoma <Money value={fy.autonomousTax} /> contra englobamento <Money value={fy.englobedTax} />.
        {fy.bestRegime === "autonoma" && !regimesIguais(fy) && <> Englobar custaria mais <Money value={fy.englobedTax - fy.autonomousTax} />.</>}</p>}
      <p>O englobamento junta o rendimento predial aos escalões gerais de IRS. A app não conhece os outros rendimentos de cada um, por isso é uma estimativa do lado predial.</p>
    </div>
  </details>;
}
