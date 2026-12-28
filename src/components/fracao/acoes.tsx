import { MoreHorizontal } from "lucide-react";
import { ContractFormButton, DeletePropertyButton, PropertyFormButton } from "@/components/forms";
import { QuotaEvidence } from "@/components/gestao/forms";
import { fmtPct } from "@/lib/format";
import type { DadosFracao } from "./dados";

export function Acoes({ dados: d }: { dados: DadosFracao }) {
  if (!d.isAdmin) return null;
  const arrendavel = d.estado !== "terreno" && d.estado !== "vendida";
  return <>
    <div className="flex flex-wrap items-center gap-2">
      {arrendavel && <ContractFormButton propertyId={d.property.id} />}
      <PropertyFormButton landlords={d.landlords} geoOptions={d.geoOptions} property={d.property} owners={d.owners} small />
      <details className="relative ml-auto">
        <summary aria-label="Mais ações" className="grid min-h-11 min-w-11 cursor-pointer list-none place-items-center rounded-full bg-carta text-tinta-2">
          <MoreHorizontal size={18} />
        </summary>
        <div className="absolute right-0 z-30 mt-2 flex w-56 flex-col gap-1 rounded-[20px] border border-regua bg-elevado p-2">
          <DeletePropertyButton id={d.property.id} />
        </div>
      </details>
    </div>
    <QuotaEvidence property={d.property} owners={d.titulares.map((t) => ({
      id: t.id, label: `${t.nome} · ${fmtPct(t.quota / 100, 0)}`, confirmed: t.confirmada,
    }))} />
  </>;
}
