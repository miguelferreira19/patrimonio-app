import { Money, Seccao } from "@/components/kit";
import { nomeProprio } from "@/lib/format";
import type { GrupoDaSemana, Semana } from "@/lib/portfolio/semana";

const MAX_NOMES = 3;

/** Nomes curtos ("Ana Silva, João Costa e mais 4"). Sem ligações: as fichas estão na lista
 *  de prédios logo abaixo, e linhas grandes aqui repetiam-na e empurravam-na para baixo. */
function nomes(g: GrupoDaSemana): string {
  const primeiros = g.pessoas.slice(0, MAX_NOMES).map((p) => nomeProprio(p.nome));
  const resto = g.inquilinos - primeiros.length;
  return resto > 0 ? `${primeiros.join(", ")} e mais ${resto}` : primeiros.join(", ");
}

function Cartao({ rotulo, g, tom }: { rotulo: string; g: GrupoDaSemana; tom: "tinta" | "perda" }) {
  return <div className="min-w-0 rounded-[20px] bg-carta p-4">
    <p className="text-sm font-semibold text-tinta-2">{rotulo}</p>
    <p className="mt-1"><Money value={g.total} escala="lg" tom={tom} /></p>
    <p className="mt-1 text-sm text-tinta-2">
      {g.inquilinos} {g.inquilinos === 1 ? "inquilino" : "inquilinos"}
    </p>
    <p className="mt-2 text-[13px] leading-snug text-tinta-2 [overflow-wrap:anywhere]">{nomes(g)}</p>
  </div>;
}

/** "O que mudou": recibos emitidos e meses que passaram a atraso nos últimos 7 dias. */
export function SemanaInicio({ semana }: { semana: Semana }) {
  const grupos = [
    { rotulo: "Pagaram", g: semana.pagaram, tom: "tinta" as const },
    { rotulo: "Passaram a atraso", g: semana.atraso, tom: "perda" as const },
  ].filter((x) => x.g.inquilinos > 0);
  return <Seccao titulo="Últimos 7 dias">
    {semana.vazia
      ? <p className="text-sm text-tinta-2">Sem novidades nos últimos 7 dias</p>
      : <div className={`grid gap-2.5 ${grupos.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {grupos.map((x) => <Cartao key={x.rotulo} {...x} />)}
      </div>}
  </Seccao>;
}
