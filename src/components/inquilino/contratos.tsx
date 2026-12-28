import Link from "next/link";
import { ContractFormButton, EndContractButton, RentUpdateButton } from "@/components/forms";
import { TermsForm } from "@/components/gestao/forms";
import { Money, Seccao } from "@/components/kit";
import { fmtDate } from "@/lib/format";
import { declaredContractDates } from "@/lib/gestao";
import { MINUTAS } from "@/lib/minutas";
import type { ContratoDoInquilino } from "@/lib/portfolio/inquilinos";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import type { Contract, RentUpdate } from "@/lib/types";
import { AbrirNaAncora } from "./abrir-na-ancora";

function Datas({ c }: { c: Contract }) {
  const prazo = c.term_kind === "sem_termo" ? "sem termo" : c.term_kind === "prazo_certo" ? "certo" : "por confirmar";
  const linhas = [
    c.pf_contract_no ? `Contrato n.º ${c.pf_contract_no}` : "",
    c.start_date ? `Início: ${fmtDate(c.start_date)}` : "",
    `Prazo: ${prazo}`,
    c.term_kind === "prazo_certo" ? `Fim previsto: ${c.expected_end_date ? fmtDate(c.expected_end_date) : "por confirmar"}` : "",
    c.end_date ? `Fim efetivo: ${fmtDate(c.end_date)}` : "",
    c.terms_confirmed_at ? `Verificado em ${fmtDate(c.terms_confirmed_at)}` : "Sem confirmação documental",
    ...declaredContractDates(c).map((d) => `${d.label}: ${fmtDate(d.date)}`),
  ];
  return <>{linhas.filter(Boolean).map((l) => <p key={l}>{l}</p>)}</>;
}

function Historico({ updates }: { updates: RentUpdate[] }) {
  if (!updates.length) return null;
  return <div>
    <h3 className="font-semibold text-tinta">Atualizações de renda</h3>
    {[...updates].sort((a, b) => b.effective_date.localeCompare(a.effective_date)).map((u) => <p key={u.id} className="mt-1">
      {fmtDate(u.effective_date)} · <Money value={u.old_rent} decimals={2} /> para <Money value={Number(u.new_rent)} decimals={2} />
      {" "}· {u.reason.replaceAll("_", " ")}
    </p>)}
  </div>;
}

/** As cartas do fim do contrato vivem aqui; as de cobrança e de renda têm sítio próprio na ficha. */
function ligacoes(c: Contract): Array<[string, string]> {
  return [[`/rendas/${c.id}`, "Consultar pagamentos"], ...(c.status === "ativo"
    ? (["oposicao", "revogacao", "cessao"] as const).map((t): [string, string] => [`/cartas/${t}/${c.id}`, MINUTAS[t].label])
    : [[`/arquivo?fracao=${c.property_id}`, "Ver documentos"] as [string, string]])];
}

function Gerir({ c }: { c: Contract }) {
  return <div className="space-y-3 rounded-2xl bg-papel p-3 [&_button]:min-h-11 [&_input]:min-h-11 [&_select]:min-h-11 [&_summary]:min-h-11">
    <div className="flex flex-wrap gap-2">
      <ContractFormButton propertyId={c.property_id} contract={c} label="Editar contrato" />
      <RentUpdateButton contract={c} />
      {c.status === "ativo" && <EndContractButton contractId={c.id} />}
    </div>
    <TermsForm contract={c} />
  </div>;
}

/** N.º 42: um bloco por contrato, ativos e cessados. Os formulários só existem para admin. */
export function ContratosDoInquilino({ contratos, updates, isAdmin }: {
  contratos: ContratoDoInquilino[]; updates: RentUpdate[]; isAdmin: boolean;
}) {
  return <Seccao titulo="Contratos">
    <AbrirNaAncora contrato={isAdmin ? contratos[0]?.contract.id : undefined} />
    <div className="space-y-2">{contratos.map(({ contract: c, property }) => <details key={c.id} id={`contrato-${c.id}`}
      className="scroll-mt-24 rounded-[20px] bg-carta px-4 py-2 text-sm text-tinta-2">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 font-semibold text-tinta">
        <span className="[overflow-wrap:anywhere]">{nomeDaFracao(property)} · {c.status === "ativo" ? "Ativo" : "Cessado"}</span>
        <Money value={Number(c.rent)} decimals={2} />
      </summary>
      <div className="space-y-3 pb-3">
        <div><Datas c={c} /></div>
        <Historico updates={updates.filter((u) => u.contract_id === c.id)} />
        <div className="flex flex-wrap gap-x-4">{ligacoes(c).map(([href, rotulo]) => <Link key={href} href={href}
          className="inline-flex min-h-11 items-center font-semibold text-tinta underline underline-offset-2">{rotulo}</Link>)}</div>
        {isAdmin && <Gerir c={c} />}
      </div>
    </details>)}</div>
  </Seccao>;
}
