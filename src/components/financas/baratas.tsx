import { Barra, Bloco, Confianca, Linha, Money, Seccao } from "@/components/kit";
import { EmptyState } from "@/components/ui";
import { Halteres } from "@/components/graficos/halteres";
import { fmtNum, fmtPct } from "@/lib/format";
import { getSnapshot, type Snapshot } from "@/lib/portfolio";
import { ehBarata, rendasBaratas, type RendaBarata } from "@/lib/portfolio/baratas";
import { decisoesDeRenda, diferencaPossivel, type DecisaoDeRenda, type ResumoDasDecisoes } from "@/lib/portfolio/decidir";
import { COEFICIENTES_OFICIAIS } from "@/lib/rent";
import { casas, contar, dia, euros, Grupos, intervalo, RESUMO } from "./subir";

/** A partir daqui a diferença para o que se pode pedir já merece gráfico. */
const MUITO_ACIMA = 1.2;
const HEROI = "text-inherit text-[length:inherit] md:text-[length:inherit]";

export default async function Baratas({ isAdmin }: { isAdmin: boolean }) {
  const snap = await getSnapshot();
  const d = decisoesDeRenda(snap);
  return <div className="space-y-6">
    <Heroi d={d} />
    <Origem d={d} />
    <Grupos linhas={d.linhas} isAdmin={isAdmin} />
    <ContratoNovo linhas={[...d.linhas, ...d.comCartaFeita]} />
    <Fracas baratas={rendasBaratas(snap).baratas} />
    <CincoAnos anos={d.cincoAnos} />
    <Detalhes snap={snap} d={d} />
  </div>;
}

function Heroi({ d: { porFazer: { n, mes }, feitas, liquidoAno } }: { d: ResumoDasDecisoes }) {
  if (!n) return <EmptyState>{feitas ? "As cartas de subida estão todas feitas." : "Nenhuma renda pode subir agora."}</EmptyState>;
  const liquido = intervalo(Math.round(liquidoAno[0]), Math.round(liquidoAno[1]), (a, b) => `entre ${a} e ${b}`);
  return <div className="space-y-3">
    <Bloco tom="tinta" rotulo={`Podes subir ${contar(n, "renda", "rendas")}`}
      valor={<Money value={mes} decimals={casas(mes)} escala="hero" className={HEROI} />}
      legenda={<>a mais por mês, até ao máximo legal<br />
        <span className="tabular-nums">são {euros(Math.round(mes * 12))} por ano; depois do IRS ficam {liquido}</span></>} />
    {feitas > 0 && <p className="text-sm text-tinta-2">{feitas === 1 ? "Outra carta já está feita" : `Outras ${feitas} cartas já estão feitas`}, fora desta conta.</p>}
  </div>;
}

function Origem({ d }: { d: ResumoDasDecisoes }) {
  if (d.anosPorAplicar <= 0) return null;
  const anos = [...new Set(d.linhas.flatMap((l) => l.carta ? l.coeficientes.slice(-1).map((c) => c.year) : []))].sort();
  const total = d.soEsteAno + d.anosPorAplicar;
  const parcelas = [[`Coeficiente de ${anos.join(" e ")}`, d.soEsteAno], ["Anos em que a renda não subiu", d.anosPorAplicar]] as const;
  return <Seccao titulo="De onde vem o aumento">
    <ul className="space-y-3">{parcelas.map(([nome, valor]) => <li key={nome} className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{nome}</span><Money value={valor} decimals={casas(valor)} />
      </div>
      <Barra parte={valor} total={total} tom="futuro" />
    </li>)}</ul>
    {d.caduca && <p className="mt-3 text-sm">Se a renda nova só valer depois de {dia(d.caduca.data)} {d.caduca.data.slice(0, 4)}, perdes {euros(d.caduca.mes)} por mês em {contar(d.caduca.rendas, "renda", "rendas")}.</p>}
  </Seccao>;
}

function ContratoNovo({ linhas }: { linhas: DecisaoDeRenda[] }) {
  const comMais = linhas.filter((l) => l.novoContrato && l.novoContrato.possivel > (l.nova ?? l.renda));
  if (!comMais.length) return null;
  const total = diferencaPossivel(linhas);
  const muito = comMais.filter((l) => l.novoContrato!.possivel >= l.renda * MUITO_ACIMA);
  return <Seccao titulo="Quando a casa mudar de inquilino">
    <div className="space-y-3">
      <Bloco tom="futuro" rotulo={<>Por mês, em {contar(comMais.length, "casa", "casas")} <Confianca nivel="estimado" /></>}
        valor={<Money value={total} decimals={0} escala="hero" className={HEROI} />}
        legenda="Só num contrato novo. Nunca se soma ao aumento de cima." />
      <Halteres rotulo="contrato novo" itens={muito.map((l) => ({ id: l.propertyId, nome: l.nome, sub: l.inquilino, href: l.href,
        hoje: l.renda, mercado: Math.floor(l.novoContrato!.possivel) }))} />
      <details>
        <summary className={RESUMO}>Quanto tempo pode ficar vazia?</summary>
        <p className="text-sm text-tinta-2">Sem inquilino durante mais tempo do que isto, o contrato novo não compensa no primeiro ano.</p>
        <ul className="divide-y divide-regua">{comMais.map((l) => <Troca key={l.contratoId} l={l} />)}</ul>
      </details>
    </div>
  </Seccao>;
}

function Troca({ l }: { l: DecisaoDeRenda }) {
  const n = l.novoContrato!, vazios = n.mesesVaziosQueCompensam;
  return <li className="py-2 text-[13px]">
    <div className="flex items-baseline justify-between gap-3 text-[15px]">
      <p className="min-w-0 font-semibold">{l.nome}</p>
      <p className="shrink-0 tabular-nums">{vazios > 0
        ? `até ${fmtNum(vazios, casas(vazios) && 1)} ${vazios === 1 ? "mês" : "meses"}` : "não compensa"}</p>
    </div>
    {n.teto !== null && n.teto < n.mercado && <p>teto legal {euros(n.teto)}</p>}
    {n.areaGrande && <p className="text-tinta-2">casa grande: esta estimativa costuma ser alta de mais</p>}
  </li>;
}

function Fracas({ baratas }: { baratas: RendaBarata[] }) {
  const fracas = baratas.filter((b) => b.rendimento !== null);
  if (!fracas.length) return null;
  return <Seccao titulo="Lojas e garagens que rendem pouco">
    <ul className="divide-y divide-regua">{fracas.map((b) => <li key={b.id}>
      <Linha href={b.href} titulo={b.nome} sub={b.inquilino} valor={<Money value={b.renda} />}>
        <p className="text-[13px] text-futuro">rende {fmtPct(b.rendimento, 1)} por ano do valor das Finanças</p>
      </Linha>
    </li>)}</ul>
  </Seccao>;
}

/** `subir` e `parado` são a renda de cada ano; o que se mostra é a diferença acumulada. */
function CincoAnos({ anos }: { anos: ResumoDasDecisoes["cincoAnos"] }) {
  let soma = 0;
  const acumulado = anos.map((a) => ({ ano: a.ano, valor: (soma += Math.round((a.subir - a.parado) * 100)) / 100 }));
  const total = soma / 100;
  if (total <= 0) return null;
  return <Seccao titulo="Em cinco anos" valor={<Confianca nivel="estimado" />}>
    <p className="mb-3 text-base">Se subires, entram mais <strong className="tabular-nums">{euros(Math.round(total))}</strong> antes de IRS.</p>
    <ul className="space-y-3">{acumulado.map((a) => <li key={a.ano} className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-sm tabular-nums">
        <span>{a.ano}</span><Money value={a.valor} />
      </div>
      <Barra parte={a.valor} total={total} tom="futuro" />
    </li>)}</ul>
  </Seccao>;
}

function Detalhes({ snap, d }: { snap: Snapshot; d: ResumoDasDecisoes }) {
  const ref = snap.correntes.find((a) => ehBarata(a) && a.mercado.deviation !== null && a.mercado.rentBenchmark)?.mercado.rentBenchmark
    ?? snap.correntes.find((a) => a.mercado.deviation !== null && a.mercado.rentBenchmark)?.mercado.rentBenchmark;
  // A mesma hipótese de `cincoAnos`: o coeficiente mais recente que se conhece.
  const ultimo = Math.max(...COEFICIENTES_OFICIAIS.map((c) => c.year), ...d.linhas.flatMap((l) => l.coeficientes.map((c) => c.year)));
  return <details className="text-sm text-tinta-2">
    <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
    <div className="space-y-2">
      <p>O mercado é a mediana do INE para novos contratos no concelho{ref ? ` (por exemplo ${ref.municipality ?? ref.parish_name}, ${ref.period})` : ""}.</p>
      <p>Para subir é preciso carta registada com 30 dias de antecedência e um ano desde a última subida.</p>
      <p>Os coeficientes que não se aplicaram recuperam-se durante três anos (artigo 1077.º do Código Civil), contados aqui de forma prudente.</p>
      <p>Se o contrato tiver regra própria de atualização, vale essa.</p>
      <p>Num contrato novo há teto quando a casa teve um contrato assinado entre outubro de 2018 e outubro de 2023. Confirma antes de pedir.</p>
      <p>IRS: em 2026 a habitação paga 10%. Para 2027 está aprovado voltar a 25% ou 28%, por isso há um intervalo.</p>
      {d.cincoAnos.length > 0 && <p>Em cinco anos: todos os anos o coeficiente de {ultimo}, e o primeiro ano contado por inteiro.</p>}
      <p>O INE não publica valores para lojas e garagens.</p>
    </div>
  </details>;
}
