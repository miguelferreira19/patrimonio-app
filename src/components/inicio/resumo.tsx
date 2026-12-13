import { rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { Barra, Bloco, Linha, MesesEmFalta, Money, Seccao } from "@/components/kit";
import { monthLabel } from "@/lib/format";
import type { QuemDeve } from "@/lib/portfolio/quem-deve";

const MOEDA_HERDADA = "text-inherit text-[length:inherit] md:text-[length:inherit] font-[number:inherit]";
const ficha = rotaDoInquilino;

/** O bloco do total em atraso e a barra "Este mês: X de Y pagaram". */
export function ResumoInicio({ q }: { q: QuemDeve }) {
  return <div className="space-y-3">
    <div className="destaque">
      <Bloco tom={q.total > 0 ? "perda" : "tinta"} tamanho="heroi"
        rotulo={q.total > 0 ? "Em atraso" : "Tudo em dia"}
        valor={q.total > 0 ? <Money value={q.total} escala="hero" className={MOEDA_HERDADA} /> : undefined}
        legenda={q.total > 0 ? `${q.inquilinos} ${q.inquilinos === 1 ? "inquilino" : "inquilinos"}` : undefined} />
    </div>
    {q.contratos > 0 && <div className="space-y-1.5">
      <p className="text-sm font-semibold text-tinta">Este mês: {q.pagos} de {q.contratos} pagaram</p>
      <Barra parte={q.pagos} total={q.contratos} tom="tinta" />
    </div>}
  </div>;
}

/** Os prédios com dívida, do maior valor para o menor; cada linha leva à ficha do inquilino. */
export function PrediosEmDivida({ q, hoje }: { q: QuemDeve; hoje: string }) {
  if (q.predios.length === 0) return null;
  return <div className="stagger space-y-5">
    {q.predios.map((p) => <section key={p.chave} aria-label={p.nome}>
      <div className="flex items-baseline justify-between gap-3 border-b border-regua pb-1.5">
        <h2 className="min-w-0 font-display text-lg font-bold [overflow-wrap:anywhere]">{p.nome}</h2>
        <Money value={p.valor} escala="lg" tom="perda" />
      </div>
      <ul className="divide-y divide-regua">
        {p.linhas.map((l) => <li key={`${l.chave}:${l.fracao}`}>
          <Linha href={ficha(l.chave)} titulo={l.fracao === p.nome ? l.nome : <>
            {/* A fração numa linha própria, pequena e cinzenta: o nome da pessoa fica sozinho e legível. */}
            <span className="mb-0.5 block text-[13px] font-semibold tracking-wide text-tinta-2">{l.fracao}</span>{l.nome}
          </>} tom="perda"
            valor={<Money value={l.valor} escala="md" tom="perda" />}>
            <MesesEmFalta meses={l.meses} hoje={hoje} />
          </Linha>
        </li>)}
      </ul>
    </section>)}
  </div>;
}

/** "Em dia: N prédios" e as fontes de recibos paradas (agrupadas por fonte, não por pessoa). */
export function EmDiaESemRecibos({ q }: { q: QuemDeve }) {
  if (q.emDia === 0 && q.semRecibos.length === 0) return null;
  return <Seccao titulo="Sem dívida">
    <ul className="divide-y divide-regua">
      {q.emDia > 0 && <li><Linha href="/imoveis" titulo={`Em dia: ${q.emDia} ${q.emDia === 1 ? "prédio" : "prédios"}`} /></li>}
      {q.semRecibos.map((f) => <li key={f.id}>
        <Linha href="/rendas#sem-informacao" titulo={`Sem recibos: ${f.nome}`}
          sub={`desde ${monthLabel(f.desde)} · ${f.fracoes} ${f.fracoes === 1 ? "fração" : "frações"}`} />
      </li>)}
    </ul>
  </Seccao>;
}
