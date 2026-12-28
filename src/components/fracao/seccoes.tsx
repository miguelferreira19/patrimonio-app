import { Carregar } from "@/components/documentos/carregar";
import { ListaDocumentos } from "@/components/documentos/lista";
import { ContractFormButton, DeleteContractButton } from "@/components/forms";
import { Linha, Money, Seccao } from "@/components/kit";
import { fmtDate } from "@/lib/format";
import { chaveDoInquilino, rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { nomeCurtoDaPessoa } from "@/lib/portfolio/nomes";
import type { Contract } from "@/lib/types";
import type { DadosFracao } from "./dados";

function datas({ start_date: de, end_date: ate }: Contract): string | undefined {
  if (de && ate) return `${fmtDate(de)} a ${fmtDate(ate)}`;
  if (de) return `desde ${fmtDate(de)}`;
  return ate ? `até ${fmtDate(ate)}` : undefined;
}

/** A página só existe sem contrato ativo, por isso todos os contratos são anteriores. */
export function ContratosAnteriores({ dados: d }: { dados: DadosFracao }) {
  if (d.ativo.contracts.length === 0) return null;
  return <Seccao titulo="Contratos anteriores">
    <ul className="divide-y divide-regua rounded-[20px] bg-carta px-4">
      {d.ativo.contracts.map((c) => <li key={c.id}>
        <Linha href={rotaDoInquilino(chaveDoInquilino(c))} titulo={nomeCurtoDaPessoa(c.tenant_name)} sub={datas(c)}
          valor={c.rent > 0 && <Money value={c.rent} decimals={2} escala="lg" />} />
        {d.isAdmin && <div className="flex flex-wrap items-center gap-2 pb-2">
          <ContractFormButton propertyId={d.property.id} contract={c} label="Editar" />
          <DeleteContractButton id={c.id} />
        </div>}
      </li>)}
    </ul>
  </Seccao>;
}

export function Documentos({ dados: d }: { dados: DadosFracao }) {
  const matriz = d.property.matriz_article?.trim() ? d.property.matriz_article : null;
  const destino = d.isAdmin && matriz ? { matriz, label: d.rotulo } : null;
  if (!destino && d.docs.length === 0) return null;
  return <Seccao titulo="Documentos">
    <div className="space-y-3 rounded-[20px] bg-carta px-4 py-3">
      {destino && <Carregar fracoes={[destino]} destino={destino} />}
      {d.docs.length > 0 && <ListaDocumentos docs={d.docs} isAdmin={d.isAdmin} />}
    </div>
  </Seccao>;
}
