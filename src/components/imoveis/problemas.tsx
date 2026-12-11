import { Linha, Money, Seccao } from "@/components/kit";
import type { Problema } from "@/lib/portfolio/problemas";

// Os mesmos três nomes do cartão do prédio (cartao-predio.tsx).
export const ROTULO_GRAVIDADE: Record<Problema["gravidade"], string> = {
  3: "Grave", 2: "A ver", 1: "A acompanhar",
};

// Só a dívida é dinheiro em falta; os outros valores são ganhos ou perdas por ano
// (aumento pelo coeficiente, renda de uma vaga) e leem-se como tal.
function Valor({ p }: { p: Problema }) {
  if (p.valor === undefined) return null;
  if (p.tipo === "em_atraso") return <Money value={p.valor} escala="lg" tom={p.gravidade === 3 ? "perda" : "tinta"} />;
  return <span className="text-sm text-tinta-2">
    {p.tipo === "renda_parada" ? "+" : ""}<Money value={p.valor} className="text-inherit" />/ano
  </span>;
}

export function ListaProblemas({ itens }: { itens: Array<{ problema: Problema; fracao?: string }> }) {
  if (itens.length === 0) return null;
  return <Seccao titulo="Problemas">
    <ul className="stagger divide-y divide-regua rounded-[20px] bg-carta px-4">
      {itens.map(({ problema: p, fracao }, i) => <li key={`${p.tipo}-${i}`}>
        <Linha href={p.href} titulo={p.texto} sub={fracao} tom={p.gravidade === 3 ? "perda" : "tinta"}
          etiqueta={ROTULO_GRAVIDADE[p.gravidade]} valor={<Valor p={p} />} />
      </li>)}
    </ul>
  </Seccao>;
}
