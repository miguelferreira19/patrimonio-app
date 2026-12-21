import { Barra, Linha, Seccao } from "@/components/kit";
import { EmptyState } from "@/components/ui";
import { MapaDeAreas } from "@/components/graficos/mapa-areas";
import { fmtEur, fmtPct } from "@/lib/format";
import { getSnapshot } from "@/lib/portfolio";
import { dependencia, LIMITE_DE_DEPENDENCIA, type Eixo, type Parcela } from "@/lib/portfolio/dependencia";
import type { Area } from "@/lib/portfolio/graficos";

const VISTAS: Array<[Eixo, string]> = [["predio", "Prédio"], ["inquilino", "Inquilino"], ["concelho", "Concelho"], ["titular", "Titular"]];

function area(p: Parcela, eixo: Eixo): Area {
  const limite = eixo === "predio" || eixo === "inquilino" ? LIMITE_DE_DEPENDENCIA[eixo] : Infinity;
  return { id: p.chave, nome: p.nome, valor: p.renda, href: p.href ?? undefined,
    tom: p.chave === "?" ? "neutro" : p.quota > limite ? "futuro" : "tinta",
    detalhe: `${p.contratos} ${p.contratos === 1 ? "contrato" : "contratos"}` };
}

export default async function Concentracao() {
  const d = dependencia(await getSnapshot());
  const maior = d.predio[0], inquilino = d.inquilino[0];
  const concelho = d.concelho.find((p) => p.chave !== "?");
  if (!maior) return <EmptyState>Sem rendas em vigor.</EmptyState>;
  return <div className="space-y-6">
    <div>
      <p className="font-display text-3xl font-bold leading-tight tracking-[-0.02em] text-tinta">{fmtPct(maior.quota, 0)} da renda vem de um prédio</p>
      <p className="mt-1 text-[15px] text-tinta-2">{maior.nome}. {inquilino && `O inquilino que mais paga pesa ${fmtPct(inquilino.quota, 0)}. `}
        {concelho && `${fmtPct(concelho.quota, 0)} está no concelho de ${concelho.nome}.`}</p>
    </div>
    <MapaDeAreas seSair sufixo="por mês"
      vistas={VISTAS.map(([id, rotulo]) => ({ id, rotulo, areas: d[id].map((p) => area(p, id)) }))}
      legenda={[{ tom: "futuro", texto: "peso grande" }, { tom: "tinta", texto: "normal" }]} />
    <Maiores titulo="Os 5 prédios que mais pesam" parcelas={d.predio} />
    <Maiores titulo="Os 5 inquilinos que mais pesam" parcelas={d.inquilino} />
    <details className="text-sm text-tinta-2">
      <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
      <div className="space-y-2">
        <p>Conta a renda dos contratos em vigor hoje, e não a que foi recebida.</p>
        <p>Os limites ({fmtPct(LIMITE_DE_DEPENDENCIA.predio, 0)} num prédio, {fmtPct(LIMITE_DE_DEPENDENCIA.inquilino, 0)} num inquilino) são um aviso da app e não uma regra.</p>
      </div>
    </details>
  </div>;
}

function Maiores({ titulo, parcelas }: { titulo: string; parcelas: Parcela[] }) {
  return <Seccao titulo={titulo}>
    <ol className="divide-y divide-regua">{parcelas.slice(0, 5).map((p) => <li key={p.chave}>
      <Linha href={p.href ?? undefined} titulo={p.nome} sub={`${fmtEur(p.renda)} por mês`} valor={fmtPct(p.quota, 0)}>
        <Barra parte={p.quota} total={1} tom="tinta" />
      </Linha>
    </li>)}</ol>
  </Seccao>;
}
