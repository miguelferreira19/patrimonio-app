import Link from "next/link";
import { Barra, Bloco, Linha, MesesEmFalta, Money, Seccao } from "@/components/kit";
import { fmtPct, monthLabel } from "@/lib/format";
import type { Sinal } from "@/lib/portfolio/antecipar";
import { Badge } from "@/components/ui";
import { rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import type { FonteSemRecibos, QuemDeve } from "@/lib/portfolio/quem-deve";
import { arredondarValor, type ValorDoConjunto } from "@/lib/portfolio/valor";

const MOEDA_HERDADA = "text-inherit text-[length:inherit] md:text-[length:inherit] font-[number:inherit]";

/** Uma linha por inquilino (quemDeve agrupa por prédio), do maior valor para o menor. */
function porInquilino(q: QuemDeve) {
  const mapa = new Map<string, { chave: string; nome: string; locais: string[]; meses: string[]; valor: number; semRecibosDesde: string | null }>();
  for (const p of q.predios) for (const l of p.linhas) {
    const d = mapa.get(l.chave) ?? { chave: l.chave, nome: l.nome, locais: [], meses: [], valor: 0, semRecibosDesde: null };
    mapa.set(l.chave, {
      ...d, valor: d.valor + l.valor, semRecibosDesde: d.semRecibosDesde ?? l.semRecibosDesde, meses: [...new Set([...d.meses, ...l.meses])].sort(),
      locais: [...d.locais, l.fracao === p.nome ? p.nome : `${p.nome} · ${l.fracao}`],
    });
  }
  return [...mapa.values()].sort((a, b) => b.valor - a.valor);
}

/** Muitas pílulas partem a linha em duas e empurram os outros nomes para fora do ecrã. */
const MAX_PILULAS = 4;

function FonteParada({ f }: { f: FonteSemRecibos }) {
  const nome = f.nome.charAt(0).toUpperCase() + f.nome.slice(1);
  return <Link href="/rendas#sem-informacao" className="flex min-h-11 items-center text-[13px] text-tinta-2 underline underline-offset-2">
    {nome}: sem recibos desde {monthLabel(f.desde)}. Os meses desde então não entram nesta conta ({f.fracoes} {f.fracoes === 1 ? "fração" : "frações"}).
  </Link>;
}

/** O total em atraso, o que fica fora da conta e quem deve. */
export function QuemDeveInicio({ q, hoje }: { q: QuemDeve; hoje: string }) {
  const devedores = porInquilino(q);
  const maior = devedores[0]?.valor ?? 0;
  return <section aria-label="Quem deve">
    <div className="destaque">
      <Bloco tom={q.total > 0 ? "perda" : "tinta"} rotulo={q.total > 0
        ? `Em atraso · ${q.inquilinos} ${q.inquilinos === 1 ? "inquilino" : "inquilinos"}` : undefined}
        valor={q.total > 0 ? <Money value={q.total} escala="hero" className={MOEDA_HERDADA} /> : "Tudo em dia"} />
    </div>
    {q.semRecibos.map((f) => <FonteParada key={f.id} f={f} />)}
    {devedores.length > 0 && <ul className="stagger divide-y divide-regua">
      {devedores.map((d) => <li key={d.chave}>
        <Linha href={rotaDoInquilino(d.chave)} titulo={<span className="line-clamp-1">{d.nome}</span>}
          valor={<Money value={d.valor} escala="lg" tom="perda" />}
          sub={<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{d.locais.join(", ")}</span>
            {d.meses.length > MAX_PILULAS
              ? <Badge tone="perda">{d.meses.length} meses, desde {monthLabel(d.meses[0], d.meses[0].slice(0, 4) !== hoje.slice(0, 4))}</Badge>
              : <MesesEmFalta meses={d.meses} hoje={hoje} />}
            {d.semRecibosDesde && <Badge>sem recibos desde {monthLabel(d.semRecibosDesde, d.semRecibosDesde.slice(0, 4) !== hoje.slice(0, 4))}</Badge>}
          </span>}>
          <div className="[&>[role=meter]]:h-1"><Barra parte={d.valor} total={maior} tom="perda" /></div>
        </Linha>
      </li>)}
    </ul>}
  </section>;
}

export function EsteMes({ q }: { q: QuemDeve }) {
  if (q.contratos === 0) return null;
  return <div className="space-y-1.5">
    <p className="text-sm font-semibold text-tinta">Este mês: {q.pagos} de {q.contratos} pagaram</p>
    <Barra parte={q.pagos} total={q.contratos} tom="tinta" />
  </div>;
}

export function QuantoVale({ v }: { v: ValorDoConjunto }) {
  if (v.comValor === 0) return null;
  return <Seccao titulo="Quanto vale">
    <Bloco tom="futuro" href="/imoveis"
      rotulo="estimativa"
      valor={<>
        <span className="block font-sans text-[13px] font-normal leading-normal tracking-normal">cerca de</span>
        <Money value={arredondarValor(v.valor)} escala="hero" className={MOEDA_HERDADA} />
      </>}
      legenda={v.rendimento === null ? undefined : `Rende ${fmtPct(v.rendimento, 1)} por ano em renda`} />
    <details className="text-[13px] text-tinta-2">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Detalhes</summary>
      <p>Nas casas, é a área vezes o preço mediano de venda do INE. Nas lojas e garagens, é o valor que as Finanças lhes dão.</p>
      {v.semValor > 0 && <p className="mt-1">Ficam de fora, por falta de dados: {v.semValor} {v.semValor === 1 ? "fração" : "frações"}.</p>}
    </details>
  </Seccao>;
}

export function AVigiar({ sinais }: { sinais: Sinal[] }) {
  if (sinais.length === 0) return null;
  return <Seccao titulo="A vigiar">
    <ul className="stagger divide-y divide-regua">
      {sinais.map((s) => <li key={s.id}>
        <Linha href={s.href} titulo={s.titulo} sub={s.sub}
          valor={s.valor === undefined ? undefined : <span className="block text-right">
            <Money value={s.valor} escala="lg" />
            <span className="block font-sans text-xs font-normal text-tinta-2">{s.unidade}</span>
          </span>} />
      </li>)}
    </ul>
  </Seccao>;
}
