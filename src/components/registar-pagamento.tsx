"use client";

import { useState } from "react";
import { Folha } from "@/components/folha";
import { PaymentForm } from "@/components/gestao/forms";
import { Field, Select } from "@/components/ui";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import type { Contract, Property } from "@/lib/types";

export type ContratoParaRegisto = { contract: Contract; property: Property; month: string; expected: number };

function Conteudo({ contratos }: { contratos: ContratoParaRegisto[] }) {
  const [id, setId] = useState(contratos.length === 1 ? contratos[0].contract.id : "");
  const escolhido = contratos.find((c) => c.contract.id === id);
  return <div className="space-y-4 [&_input]:min-h-11 [&_select]:min-h-11 [&_summary]:min-h-11">
    {contratos.length > 1 && <Field label="Contrato"><Select value={id} onChange={(e) => setId(e.target.value)} required>
      <option value="">Escolher contrato</option>
      {contratos.map(({ contract, property }) => <option key={contract.id} value={contract.id}>
        {nomeDaFracao(property)} · {contract.pf_contract_no ?? "Contrato"}
      </option>)}
    </Select></Field>}
    {escolhido && <PaymentForm key={id} {...escolhido} receipts={[]} />}
  </div>;
}

/** Só para admin: o pagamento que não passa por recibo do Portal (as rendas do avô). */
export function RegistarPagamento({ contratos }: { contratos: ContratoParaRegisto[] }) {
  if (!contratos.length) return null;
  return <div className="min-w-0 [&>button]:min-h-11 [&>button]:w-full">
    <Folha rotulo="Registar pagamento sem recibo" titulo="Registar pagamento sem recibo" variante="outline">
      <Conteudo contratos={contratos} />
    </Folha>
  </div>;
}
