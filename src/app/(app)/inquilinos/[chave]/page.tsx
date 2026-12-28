import { CabecalhoInquilino } from "@/components/inquilino/cabecalho";
import { carregarFicha } from "@/components/inquilino/carregar";
import { CartasInquilino } from "@/components/inquilino/cartas";
import { ContratosDoInquilino } from "@/components/inquilino/contratos";
import { resumoParaPartilhar } from "@/components/inquilino/dados";
import { FactosInquilino } from "@/components/inquilino/factos";
import { Partilhar } from "@/components/inquilino/partilhar";
import { UltimosMeses } from "@/components/inquilino/ultimos";
import { RegistarPagamento } from "@/components/registar-pagamento";

export const dynamic = "force-dynamic";

export default async function InquilinoPage({ params, searchParams }: {
  params: Promise<{ chave: string }>; searchParams: Promise<{ contrato?: string }>;
}) {
  const [{ chave }, { contrato }] = await Promise.all([params, searchParams]);
  // O URL leva o id opaco (`idPublico`); o formato antigo `nif:`/`nome:` continua a abrir.
  const f = await carregarFicha(chave, contrato);
  return <div className="mx-auto w-full max-w-2xl space-y-5 tabular-nums">
    <CabecalhoInquilino linha={f.linha} predio={f.predio} hoje={f.snap.hoje} />
    <Partilhar titulo={f.linha.nome} texto={resumoParaPartilhar(f.linha, f.snap.hoje)} />
    <CartasInquilino atrasos={f.devedor?.contratos ?? []} cartas={f.cartas} />
    <UltimosMeses tira={f.linha.tira} recebido={f.recebido} />
    <FactosInquilino ficha={f.ficha} atualizacao={f.atualizacao} diaHabitual={f.dia}
      ativos={f.ativos} isAdmin={f.isAdmin} arquivo={f.arquivo} />
    <ContratosDoInquilino contratos={f.ficha.contratos} updates={f.updates} isAdmin={f.isAdmin} />
    {f.isAdmin && <RegistarPagamento contratos={f.contratos} />}
    {f.ficha.porNome && <details className="rounded-[20px] bg-carta px-4 py-2 text-sm text-tinta-2">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-tinta">Detalhes</summary>
      <p className="pb-3">Sem NIF registado, esta ficha agrupa contratos pelo nome e pode juntar homónimos.</p>
    </details>}
  </div>;
}
