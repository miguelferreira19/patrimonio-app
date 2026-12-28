import { Money } from "@/components/kit/money";
import { LinhaDaRenda } from "./linha";
import type { seccoesDeRendas } from "./seccoes";

type Seccao = ReturnType<typeof seccoesDeRendas>[number];

const COR: Record<Seccao["id"], string> = {
  "em-atraso": "bg-perda", "em-dia": "bg-tinta", "sem-informacao": "border border-dashed border-tinta-3",
};

function ValorDaSeccao({ s, escala }: { s: Seccao; escala: "md" | "lg" }) {
  const atraso = s.id === "em-atraso";
  return <>
    <Money value={s.valor} escala={escala} tom={atraso ? "perda" : "tinta"} />
    {!atraso && <span className="text-xs text-tinta-2"> por mês</span>}
  </>;
}

/** A largura é o número de inquilinos. A legenda é a ligação que o leitor de ecrã lê. */
function BarraDasSeccoes({ seccoes }: { seccoes: Seccao[] }) {
  return <nav aria-label="Inquilinos em cada grupo">
    <div className="flex gap-1">
      {seccoes.map((s) => <a key={s.id} href={`#${s.id}`} style={{ flexGrow: s.linhas.length }}
        aria-hidden tabIndex={-1} className="flex h-11 min-w-3 basis-0 items-center">
        <span className={`barra-cresce block h-4 w-full rounded-[6px] ${COR[s.id]}`} />
      </a>)}
    </div>
    <div className="flex flex-wrap gap-x-4">
      {seccoes.map((s) => <a key={s.id} href={`#${s.id}`} className="flex min-h-11 items-center gap-1.5 text-[13px] text-tinta-2">
        <span aria-hidden className={`h-3 w-3 shrink-0 rounded-[3px] ${COR[s.id]}`} />
        <span><span className="font-semibold">{s.titulo}</span> · {s.linhas.length} · <ValorDaSeccao s={s} escala="md" /></span>
      </a>)}
    </div>
  </nav>;
}

/** Os que também têm a fonte parada mas já deviam antes: estão em "Em atraso". */
function NotaSemInformacao({ devedores }: { devedores: number }) {
  return <p className="mb-1 text-[13px] text-tinta-2">
    As Finanças ainda não nos deram os recibos destes contratos. Não quer dizer que não pagaram.
    {devedores === 1 && " Mais 1 inquilino sem recibos está no grupo Em atraso, porque já devia antes."}
    {devedores > 1 && ` Mais ${devedores} inquilinos sem recibos estão no grupo Em atraso, porque já deviam antes.`}
  </p>;
}

export function ListaDeRendas({ seccoes, devedoresSemRecibos, hoje }: {
  seccoes: Seccao[]; devedoresSemRecibos: number; hoje: string;
}) {
  if (!seccoes.length) return <div className="vazio">Ainda não há rendas</div>;
  return <div className="min-w-0 space-y-5">
    <BarraDasSeccoes seccoes={seccoes} />
    <div className="space-y-6">
      {seccoes.map((s) => <section key={s.id} id={s.id} className="scroll-mt-24">
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="font-display text-xl font-bold text-tinta">{s.titulo} <span className="tabular-nums text-tinta-2">{s.linhas.length}</span></h2>
          <p><ValorDaSeccao s={s} escala="lg" /></p>
        </div>
        {s.id === "sem-informacao" && <NotaSemInformacao devedores={devedoresSemRecibos} />}
        {s.id === "em-atraso" && devedoresSemRecibos > 0 && !seccoes.some((x) => x.id === "sem-informacao")
          && <p className="mb-1 text-[13px] text-tinta-2">Sem recibos novos das Finanças: {devedoresSemRecibos}. Já deviam antes.</p>}
        <ul className="stagger divide-y divide-regua">
          {s.linhas.map((l) => <li key={l.chave}><LinhaDaRenda linha={l} hoje={hoje} /></li>)}
        </ul>
      </section>)}
    </div>
  </div>;
}
