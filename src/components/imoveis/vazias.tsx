import { Linha, Money, Seccao } from "@/components/kit";
import { Badge } from "@/components/ui";
import { monthLabel } from "@/lib/format";
import type { CasaVazia } from "@/lib/portfolio/imoveis";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import { contar } from "./modelo";

function Casa({ c, certa }: { c: CasaVazia; certa: boolean }) {
  return <Linha href={`/fracoes/${c.ativo.property.id}`} titulo={nomeDaFracao(c.ativo.property)}
    sub={certa ? (c.desde ? `vaga desde ${monthLabel(c.desde)}` : "vaga") : undefined}>
    {!certa && <div><Badge>arrendada, sem contrato registado</Badge></div>}
    {certa && c.podiaRender !== null && <p className="text-[13px] text-futuro">
      podia render cerca de <Money value={Math.round(c.podiaRender)} className="text-inherit" /> por mês
    </p>}
  </Linha>;
}

export function CasasVazias({ casas, ocupadas, anexos, outras }: {
  casas: CasaVazia[]; ocupadas: CasaVazia[]; anexos: number; outras: number;
}) {
  if (casas.length + ocupadas.length === 0) return null;
  const outros = [anexos > 0 && contar(anexos, "garagem ou arrumo vago", "garagens e arrumos vagos"),
    outras > 0 && contar(outras, "loja ou outro espaço vago", "lojas e outros espaços vagos")].filter(Boolean).join(" e ");
  return <Seccao titulo="Casas vazias">
    <div className="rounded-[20px] bg-carta px-4">
      <ul className="divide-y divide-regua">
        {casas.map((c) => <li key={c.ativo.property.id}><Casa c={c} certa /></li>)}
        {ocupadas.map((c) => <li key={c.ativo.property.id}><Casa c={c} certa={false} /></li>)}
      </ul>
      {outros && <p className="py-3 text-[13px] text-tinta-2">e mais {outros}</p>}
    </div>
  </Seccao>;
}
