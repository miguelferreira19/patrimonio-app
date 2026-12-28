import { Linha, Money, Seccao } from "@/components/kit";
import { nomeProprio } from "@/lib/format";
import type { AnoDoSenhorio } from "@/lib/portfolio/ano";
import { destinoImpostos } from "@/components/financas/modelo";

export default function Familia({ lista, ano }: { lista: AnoDoSenhorio[]; ano: number }) {
  const comContas = lista.filter(({ fy }) => fy.grossRent > 0 || fy.bestTax > 0);
  if (!comContas.length) return null;
  return <Seccao titulo="Imposto de cada senhorio">
    <ul className="divide-y divide-regua">{comContas.map(({ landlord, fy }) => <li key={landlord.id}>
      <Linha href={destinoImpostos({ ano: String(ano), senhorio: landlord.id })} titulo={nomeProprio(landlord.name)}
        sub={Math.abs(fy.autonomousTax - fy.englobedTax) < 1 ? "Igual nos dois regimes"
          : fy.bestRegime === "autonoma" ? "Fica melhor na taxa autónoma" : "Fica melhor a englobar"}
        valor={<Money value={fy.bestTax} />} />
    </li>)}</ul>
  </Seccao>;
}
