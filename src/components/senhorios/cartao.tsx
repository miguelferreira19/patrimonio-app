import { LandlordFormButton } from "@/components/forms";
import { contar } from "@/components/imoveis/modelo";
import { Money } from "@/components/kit";
import { fmtEur, nomeProprio } from "@/lib/format";
import type { Landlord } from "@/lib/types";
import { mascararIban } from "@/lib/validar";
import type { ContaDoSenhorio } from "./contas";
import { Parcelas } from "./total";

function Editar({ landlord }: { landlord: Landlord }) {
  return <span className="shrink-0 [&>button]:min-h-11"><LandlordFormButton landlord={landlord} /></span>;
}

function Detalhes({ conta }: { conta: ContaDoSenhorio }) {
  const { landlord, quota } = conta;
  const factos = [
    ["NIF", landlord.nif],
    ["IBAN", landlord.iban && mascararIban(landlord.iban)],
    [conta.quotasDiferentes ? "Quota média" : "Quota", quota === null ? null : `${Math.round(quota)}%`],
    ["Morada", landlord.address?.trim()],
  ].filter((f): f is [string, string] => !!f[1]);
  if (factos.length === 0) return null;
  return <details className="text-sm text-tinta-2">
    <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-tinta">Detalhes</summary>
    <dl className="space-y-1 pb-2">
      {factos.map(([nome, valor]) => <div key={nome} className="flex gap-2">
        <dt>{nome}</dt>
        <dd className="min-w-0 text-tinta [overflow-wrap:anywhere]">{valor}</dd>
      </div>)}
    </dl>
  </details>;
}

export function CartaoSenhorio({ conta, ano }: { conta: ContaDoSenhorio; ano: string }) {
  const { landlord, nFracoes, vagas, recebido, despesas, liquido } = conta;
  const comMovimento = recebido !== 0 || despesas !== 0;
  return <li id={`senhorio-${landlord.id}`} className="scroll-mt-4 space-y-3 rounded-[20px] bg-carta px-4 py-3.5">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-base font-semibold [overflow-wrap:anywhere]">{nomeProprio(landlord.name)}</h2>
        {nFracoes > 0 && <p className="text-[13px] text-tinta-2">
          {contar(nFracoes, "fração", "frações")}{vagas > 0 && `, ${contar(vagas, "vaga", "vagas")}`}
        </p>}
        {conta.semMorada && <p className="text-[13px] font-semibold">Falta a morada</p>}
      </div>
      <Editar landlord={landlord} />
    </div>
    {comMovimento && <div>
      <Money value={liquido} escala="hero" className="block text-[36px]!" />
      <p className="text-[13px] text-tinta-2">líquido em {ano}</p>
    </div>}
    {recebido === 0 && <p className="text-sm text-tinta-2">Sem recebimentos este ano</p>}
    <Parcelas recebido={recebido} despesas={despesas} rendaMensal={conta.rendaMensal} ano={ano} />
    <Detalhes conta={conta} />
  </li>;
}

/** Sem frações correntes. Quem vendeu a única fração ainda pode ter recebido este ano. */
export function LinhaSemFracoes({ conta, ano }: { conta: ContaDoSenhorio; ano: string }) {
  const { landlord, recebido, despesas } = conta;
  const valores = [
    recebido !== 0 && `recebido em ${ano}: ${fmtEur(recebido)}`,
    despesas !== 0 && `despesas: ${fmtEur(despesas)}`,
  ].filter(Boolean).join(" · ");
  return <li id={`senhorio-${landlord.id}`} className="scroll-mt-4 py-2">
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="font-semibold [overflow-wrap:anywhere]">{nomeProprio(landlord.name)}</p>
        {valores && <p className="text-[13px] text-tinta-2">{valores}</p>}
        {conta.semMorada && <p className="text-[13px] font-semibold">Falta a morada</p>}
      </div>
      <Editar landlord={landlord} />
    </div>
    <Detalhes conta={conta} />
  </li>;
}
