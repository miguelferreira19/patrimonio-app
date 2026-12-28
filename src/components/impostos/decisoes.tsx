import { Linha, Money, Seccao } from "@/components/kit";
import { AIMI_THRESHOLD_COUPLE, AIMI_THRESHOLD_SINGLE } from "@/lib/irs";
import { fmtPct, nomeProprio } from "@/lib/format";
import type { AnoDoSenhorio } from "@/lib/portfolio/ano";

/** AIMI: é por pessoa, por isso na família soma-se o imposto de cada um, nunca o VPT. */
export default function Aimi({ lista }: { lista: AnoDoSenhorio[] }) {
  const imposto = lista.reduce((s, a) => s + a.aimi.tax, 0);
  const comVpt = lista.filter((a) => a.aimi.totalVpt > 0 || a.aimi.excludedCount > 0);
  if (!comVpt.length) return null;
  return <Seccao titulo="AIMI">
    {imposto > 0 && <Linha titulo="Confirmar o AIMI e deduzi-lo no quadro 9" valor={<Money value={imposto} />} />}
    <details className="text-sm text-tinta-2"><summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
      {imposto === 0 && <p>Sem exposição a AIMI.</p>}
      {comVpt.map(({ landlord, aimi }) => <p key={landlord.id}>
        {nomeProprio(landlord.name)}: VPT tributável <Money value={aimi.totalVpt} />, AIMI <Money value={aimi.tax} />.{" "}
        {aimi.excludedCount} frações isentas, no valor de <Money value={aimi.excludedVpt} />. Limite individual{" "}
        {aimi.overSingle ? "ultrapassado" : "não atingido"}; limite de casal {aimi.overCouple ? "ultrapassado" : "não atingido"}.
      </p>)}
      <p>Limite individual <Money value={AIMI_THRESHOLD_SINGLE} />; de casal <Money value={AIMI_THRESHOLD_COUPLE} />.</p>
      <p>Taxas marginais do art. 135.º-F: {fmtPct(0.007, 1)} acima de <Money value={600000} />, {fmtPct(0.01, 0)} acima de <Money value={1000000} /> e {fmtPct(0.015, 1)} acima de <Money value={2000000} />.</p>
      <p className="pb-3">Ficam de fora os rústicos e os urbanos de comércio, indústria ou serviços (art. 135.º-B n.º 2). O valor assume tributação separada; com tributação conjunta a dedução é do casal. Confirmar na nota da AT: é dedutível no quadro 9 do Anexo F.</p>
    </details>
  </Seccao>;
}
