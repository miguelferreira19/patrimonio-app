import Link from "next/link";
import { Barra, Bloco, Money, Seccao } from "@/components/kit";
import { BarraDeIntervalo } from "@/components/graficos/intervalo";
import { cn } from "@/lib/cn";
import { fmtEur, fmtNum, fmtPct } from "@/lib/format";
import { getSnapshot } from "@/lib/portfolio";
import { estaVaga } from "@/lib/portfolio/imoveis";
import { LOJAS_PEDIDO, PERIODO, TERRENO_GRANDE_M2, TERRENOS_PEDIDO, VARIACAO, VENDAS } from "@/lib/portfolio/mercado-viseu";
import { arredondarValor, vendaDaCarteira, type CasaParaVender, type ComPedido, type VendaDaCarteira } from "@/lib/portfolio/valor";
import type { Intervalo } from "@/lib/portfolio/venda";
import { contar, RESUMO } from "./subir";

const A_VISTA = 6;
const entre = (i: Intervalo) => `${fmtEur(arredondarValor(i.baixo))} a ${fmtEur(arredondarValor(i.alto))}`;
const milhoes = (v: number) => (v / 1e6).toLocaleString("pt-PT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Uma casa sozinha não se sabe ao milhar: arredonda-se a 5 000 €. */
const daCasa = (i: Intervalo) => { const r = (v: number) => fmtEur(Math.round(v / 5000) * 5000); return `${r(i.baixo)} a ${r(i.alto)}`; };

export default async function QuantoVale() {
  const snap = await getSnapshot();
  const v = vendaDaCarteira(snap);
  if (!v.casas.length) return <p className="vazio rounded-[20px] bg-carta p-5 text-sm text-tinta-2">Ainda não há casas com área registada.</p>;
  const escala = Math.max(...v.casas.map((c) => c.venda.alto));
  const livres = v.casas.filter((c) => estaVaga(c.ativo)), ocupadas = v.casas.filter((c) => !estaVaga(c.ativo));
  const nome = (id: string) => snap.nomesCurtos[id];
  return <div className="space-y-6">
    <Heroi v={v} ocupadas={ocupadas.length} />
    {v.rendas.n > 0 && <Rendas {...v.rendas} />}
    <Lista titulo="Livres para vender" nota="Sem inquilino: o preço é o de uma casa vazia." casas={livres} escala={escala} nome={nome} />
    <Lista titulo="Com inquilino" nota="O preço é o da casa vazia. Com o inquilino lá dentro, conta com menos." casas={ocupadas} escala={escala} nome={nome} />
    <ForaDoTotal v={v} nome={nome} />
    <Seccao titulo="Para ter um preço certo">
      <ul className="space-y-2 text-sm text-tinta-2">
        <li><b className="text-tinta">O estado da casa.</b> É o que mais mexe no preço e a app não o conhece.</li>
        <li><b className="text-tinta">Quanto desce com inquilino.</b> Não há números publicados para Viseu. Só um avaliador ou uma proposta o diz.</li>
        <li><b className="text-tinta">Uma avaliação antes de vender.</b> Um perito avaliador registado na CMVM dá um valor por escrito.</li>
        {v.terrenosSemArea > 0 && <li><b className="text-tinta">A área dos terrenos.</b> Está na caderneta de cada um.</li>}
        {v.terrenos.length > 0 && <li><b className="text-tinta">Se dá para construir nos terrenos.</b> Vê-se no PDM, na Câmara de Viseu. Se der, valem bastante mais.</li>}
      </ul>
    </Seccao>
    <Detalhes casas={v.casas} />
  </div>;
}

function Heroi({ v, ocupadas }: { v: VendaDaCarteira; ocupadas: number }) {
  return <Bloco tom="tinta" tamanho="heroi" rotulo={`Vazias, as ${v.casas.length} casas vendiam-se por`}
    valor={<span className="block text-[clamp(1.75rem,9.5vw,52px)]">{milhoes(v.total.baixo)} a {milhoes(v.total.alto)}{" "}
      <span className="text-[0.5em] tracking-normal">milhões de euros</span></span>}
    legenda="estimativa, antes de impostos e comissões">
    {ocupadas > 0 && <p className="text-[15px] font-semibold">{ocupadas === 1 ? "Uma tem" : `${ocupadas} têm`} inquilino, e isso costuma baixar o preço.</p>}
  </Bloco>;
}

function Rendas({ hoje, mercado, n }: VendaDaCarteira["rendas"]) {
  const maior = Math.max(hoje, mercado);
  return <Seccao titulo="E as rendas" nota={`${contar(n, "casa arrendada", "casas arrendadas")}, por mês. O mercado só se alcança com um contrato novo.`}>
    <dl className="space-y-3">{([["Hoje", hoje, "tinta"], ["No mercado", mercado, "futuro"]] as const).map(([nome, valor, tom]) => <div key={nome} className="space-y-1">
      <div className="flex items-baseline justify-between gap-3"><dt className="text-sm font-semibold">{nome}</dt><dd><Money value={Math.round(valor)} escala="lg" /></dd></div>
      <Barra parte={valor} total={maior} tom={tom} />
    </div>)}</dl>
    <p className="mt-2 text-sm text-tinta-2">As rendas estão a {fmtPct(hoje / mercado)} do mercado.{" "}
      <Link href="/financas?tab=baratas" className="font-semibold text-acao">Ver o que podes subir</Link></p>
  </Seccao>;
}

function Lista({ titulo, nota, casas, escala, nome }: {
  titulo: string; nota: string; casas: CasaParaVender[]; escala: number; nome: (id: string) => string;
}) {
  if (!casas.length) return null;
  const itens = (cs: CasaParaVender[]) => <ul className="divide-y divide-regua">{cs.map((c) => <li key={c.ativo.property.id}><Casa c={c} escala={escala} nome={nome(c.ativo.property.id)} /></li>)}</ul>;
  const resto = casas.length - A_VISTA;
  return <Seccao titulo={titulo} nota={nota} valor={<span className="text-sm tabular-nums">{contar(casas.length, "casa", "casas")}</span>}>
    {itens(casas.slice(0, A_VISTA))}
    {resto > 0 && <details><summary className={RESUMO}>{resto === 1 ? "Ver a outra" : `Ver as outras ${resto}`}</summary>{itens(casas.slice(A_VISTA))}</details>}
  </Seccao>;
}

function Casa({ c, escala, nome }: { c: CasaParaVender; escala: number; nome: string }) {
  const { venda: v, renda, rendaDeMercado: mercado, parte } = c, baixa = v.confianca === "baixa";
  return <Link href={`/fracoes/${c.ativo.property.id}`} className="cartao-link block min-h-11 space-y-1.5 py-3 hover:shadow-none!">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <span className="text-base font-semibold [overflow-wrap:anywhere]">{nome}</span>
      <span className="font-display text-base font-bold tabular-nums">{daCasa(v)}</span>
    </div>
    <BarraDeIntervalo baixo={v.baixo} meio={v.meio} alto={v.alto} escala={escala} />
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] text-tinta-2">
      <span className="tabular-nums">{renda !== null ? `renda ${fmtEur(renda)}` : estaVaga(c.ativo) ? "sem renda" : "renda por saber"}{mercado !== null && ` · mercado ${fmtEur(Math.round(mercado))}`}</span>
      <span className={cn("font-semibold", !baixa && "text-tinta")}>confiança {baixa ? "baixa" : "média"}</span>
    </div>
    {baixa && <p className="text-[13px] text-tinta-2">Porque {v.porque.join(" e ")}.</p>}
    {parte < 1 && <p className="text-[13px] text-tinta-2">Só a parte da família, {fmtPct(parte)}.</p>}
  </Link>;
}

function ForaDoTotal({ v, nome }: { v: VendaDaCarteira; nome: (id: string) => string }) {
  if (!v.lojas.length && !v.outros.n && !v.terrenos.length && !v.terrenosSemArea && !v.semDados) return null;
  const linha = "flex flex-wrap items-baseline justify-between gap-x-3 py-3";
  return <Seccao titulo="Fora do total" nota="Aqui não há preços de venda publicados.">
    <ul className="divide-y divide-regua rounded-[20px] bg-carta px-4 text-sm">
      <Pedidos itens={v.lojas} nome={nome} titulo={contar(v.lojas.length, "loja", "lojas")} ver="Ver cada loja"
        nota="É o que se pede em anúncios de lojas usadas. Vende-se por menos." />
      {v.outros.n > 0 && <li className={linha}><b>{contar(v.outros.n, "garagem, arrumo ou outro espaço", "garagens, arrumos e outros espaços")}</b>
        <span className="tabular-nums">{fmtEur(arredondarValor(v.outros.valor))} nas Finanças</span></li>}
      <Pedidos itens={v.terrenos} nome={nome} titulo={contar(v.terrenos.length, "terreno", "terrenos")} ver="Ver cada terreno"
        nota="É o que se pede em anúncios de terrenos rústicos, e varia muito. Vende-se por menos." />
      {v.terrenosSemArea > 0 && <li className={linha}><b>{contar(v.terrenosSemArea, "terreno", "terrenos")}</b><span className="text-tinta-2">falta a área</span></li>}
      {v.semDados > 0 && <li className={linha}><b>{contar(v.semDados, "fração", "frações")}</b><span className="text-tinta-2">sem área nem valor</span></li>}
    </ul>
  </Seccao>;
}

function Pedidos({ itens, titulo, nota, ver, nome }: { itens: ComPedido[]; titulo: string; nota: string; ver: string; nome: (id: string) => string }) {
  if (!itens.length) return null;
  const soma = itens.reduce((s, l) => ({ baixo: s.baixo + l.pedido.baixo, alto: s.alto + l.pedido.alto }), { baixo: 0, alto: 0 });
  return <li className="py-3">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3"><b>{titulo}</b><b className="tabular-nums">{entre(soma)}</b></div>
    <p className="text-[13px] text-tinta-2">{nota}</p>
    <details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">{ver}</summary>
      <ul className="space-y-1.5 pb-1">{itens.map((l) => <li key={l.ativo.property.id} className="flex flex-wrap justify-between gap-x-3">
        <span>{nome(l.ativo.property.id)}</span><span className="tabular-nums">{entre(l.pedido)}</span></li>)}</ul></details>
  </li>;
}

function Detalhes({ casas }: { casas: CasaParaVender[] }) {
  const renda = casas.find((c) => c.rendaDeMercado !== null)?.ativo.mercado.rentBenchmark;
  return <details className="text-sm text-tinta-2">
    <summary className={RESUMO}>Como se chegou aqui</summary>
    <div className="space-y-2">
      <p><b>O preço.</b> Um apartamento em Viseu fica entre {fmtEur(VENDAS.usadas)} por m², a mediana das casas usadas vendidas ({PERIODO.usadas}), e {fmtEur(VENDAS.apartamentos)}, a mediana dos bancos para apartamentos ({PERIODO.bancos}). Ambas são do INE. A primeira junta apartamentos e moradias; a segunda junta novos e usados.</p>
      <p><b>Prédios e moradias inteiras.</b> Entre {fmtEur(VENDAS.moradias)}, dos bancos para moradias, e {fmtEur(VENDAS.usadas)}.</p>
      <p><b>De casa para casa.</b> O intervalo de cada uma vai de {fmtPct(VARIACAO.baixo)} a {fmtPct(VARIACAO.alto)} do preço médio. É quanto variam {VARIACAO.amostra} apartamentos usados à venda em Viseu, de 1970 a 2014. Metade desses anúncios fica dentro do intervalo. Dos anúncios só se usa essa variação, porque são preços pedidos.</p>
      <p><b>No total</b> as casas mais caras e mais baratas compensam-se, por isso o intervalo é mais curto do que a soma dos de cada casa.</p>
      {renda && <p><b>Rendas de mercado.</b> A área de cada casa vezes a mediana do INE para contratos novos na zona. Por exemplo {renda.municipality ?? renda.parish_name}, {fmtNum(renda.rent_median_m2, 2)} € por m² ({renda.period}). As rendas de lojas ficam de fora, por haver poucos anúncios.</p>}
      <p><b>Lojas.</b> Entre {fmtEur(LOJAS_PEDIDO.baixo)} e {fmtEur(LOJAS_PEDIDO.alto)} por m², pedidos em {LOJAS_PEDIDO.amostra} anúncios a {PERIODO.anuncios}.</p>
      <p><b>Terrenos.</b> Área da caderneta vezes o que se pede por terrenos rústicos: {fmtNum(TERRENOS_PEDIDO.pequenos.baixo)} € a {fmtNum(TERRENOS_PEDIDO.pequenos.alto)} € por m² até {fmtNum(TERRENO_GRANDE_M2, 0)} m² ({TERRENOS_PEDIDO.pequenos.amostra} anúncios) e {fmtNum(TERRENOS_PEDIDO.grandes.baixo)} € a {fmtNum(TERRENOS_PEDIDO.grandes.alto)} € nos maiores ({TERRENOS_PEDIDO.grandes.amostra} anúncios). Nos com construção pede-se muito mais.</p>
      <p>A área das casas é a bruta privativa da caderneta, a mesma das vendas do INE. Nos valores dos bancos não foi possível confirmar que a área seja medida da mesma maneira. Onde a família tem menos de 50%, conta só a sua parte.</p>
    </div>
  </details>;
}
