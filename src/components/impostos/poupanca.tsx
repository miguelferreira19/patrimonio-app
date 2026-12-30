import { Linha, Money, Seccao } from "@/components/kit";
import { fmtPct, nomeProprio } from "@/lib/format";
import { contratosSemPrazo } from "@/lib/portfolio/contagens";
import type { AnoDoSenhorio, ContratoElegivel } from "@/lib/portfolio/ano";
import { art72DaFamilia, contratosPorEsclarecer, poupancaDoEnglobamento } from "@/lib/portfolio/poupanca";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import type { Snapshot } from "@/lib/portfolio/snapshot";

/** `snap` só vem na vista Família: os contratos por esclarecer não se repartem por senhorio. */
export default function Poupanca({ lista, ano, snap, nomes }: {
  lista: AnoDoSenhorio[]; ano: number; snap: Pick<Snapshot, "correntes" | "hoje"> | null; nomes: Map<string, string>;
}) {
  const englobar = lista.map((a) => ({ landlord: a.landlord, valor: poupancaDoEnglobamento(a.fy) }))
    .filter((e) => e.valor > 0);
  const art72 = art72DaFamilia(lista);
  const porEsclarecer = snap ? contratosPorEsclarecer(snap) : [];
  if (!englobar.length && !art72.length && !porEsclarecer.length) return null;
  return <Seccao titulo="O que se pode poupar">
    <div className="divide-y divide-regua">
      {englobar.map(({ landlord, valor }) => <Linha key={landlord.id}
        titulo={`Optar pelo englobamento · ${nomeProprio(landlord.name)}`} sub={`IRS ${ano}, sem contar outros rendimentos`}
        valor={<Money value={valor} />} />)}
      {art72.length > 0 && <Art72 linhas={art72} nomes={nomes} />}
      {snap && porEsclarecer.length > 0 && <PorEsclarecer linhas={porEsclarecer} longos={contratosSemPrazo(snap).longos} />}
    </div>
  </Seccao>;
}

function Art72({ linhas, nomes }: { linhas: ContratoElegivel[]; nomes: Map<string, string> }) {
  const total = linhas.reduce((s, l) => s + l.savings, 0);
  return <div>
    <Linha titulo={`Comunicar ${linhas.length} ${linhas.length === 1 ? "contrato" : "contratos"} à AT (art. 72.º)`}
      sub="por ano a partir de 2027, à renda atual" valor={<Money value={total} />} />
    <details className="text-sm text-tinta-2"><summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
      <ul>{linhas.map((l) => <li key={l.contract.id}>
        {nomes.get(l.contract.property_id) ?? "Fração"} · prazo de {l.anos} anos · {fmtPct(l.rate, 0)}
      </li>)}</ul>
      <p className="py-2">Conta a duração do prazo do contrato, em habitação permanente, comunicada à AT (Portaria 110/2019). Poupa face à taxa autónoma: não se soma ao englobamento.</p>
    </details>
  </div>;
}

function PorEsclarecer({ linhas, longos }: { linhas: ReturnType<typeof contratosPorEsclarecer>; longos: number }) {
  return <details>
    <summary className="flex min-h-11 cursor-pointer flex-col justify-center py-2">
      <span className="font-semibold">{linhas.length} {linhas.length === 1 ? "contrato" : "contratos"} de habitação por esclarecer</span>
      {longos > 0 && <span className="text-[13px] text-tinta-2">{longos} já {longos === 1 ? "leva" : "levam"} 5 anos ou mais</span>}
      <span className="text-[13px] font-semibold text-acao">Ver a lista</span>
    </summary>
    <ul className="divide-y divide-regua">{linhas.map(({ property, anos }) => <li key={property.id}>
      <Linha href={`/fracoes/${property.id}`} titulo={nomeDaFracao(property)}
        sub={anos === null ? "sem data de início" : anos < 1 ? "há menos de 1 ano" : `há ${anos} ${anos === 1 ? "ano" : "anos"}`} />
    </li>)}</ul>
  </details>;
}
