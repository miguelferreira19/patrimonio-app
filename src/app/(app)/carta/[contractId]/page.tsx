import Link from "next/link";
import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { Card, EmptyState } from "@/components/ui";
import { PapelImpresso } from "@/components/papel-impresso";
import { FolhaDaCarta } from "@/components/cartas/folha";
import { getSession } from "@/lib/data";
import { fmtDate, todayISO } from "@/lib/format";
import { minutaAtualizacaoRenda, type MinutaDados } from "@/lib/minutas";
import { montarFolha, remetenteDosSenhorios } from "@/lib/minutas-folha";
import { atualizacaoDoContrato } from "@/lib/portfolio/atualizacao-load";
import type { Contract, Landlord, Property, PropertyOwner } from "@/lib/types";
import { linha, linhas } from "@/lib/supabase/dados";

export const dynamic = "force-dynamic";

// A folha A4 e as regras de impressão mudaram-se para `components/papel-impresso.tsx`
// quando as minutas passaram a precisar exatamente das mesmas (2026-07-30).

// Casos de fronteira (contrato inexistente/cessado, sem senhorio, sem coeficiente,
// ainda não elegível): Card com explicação em vez de crashar.
function NaoDisponivel({ propertyId, children }: { propertyId?: string; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <p className="text-xs text-tinta-3">
        <Link href="/imoveis" className="hover:text-acao hover:underline">
          Frações
        </Link>
        {propertyId && (
          <>
            <span className="mx-1.5 text-tinta-3">/</span>
            <Link href={`/fracoes/${propertyId}`} className="hover:text-acao hover:underline">
              Fração
            </Link>
          </>
        )}
        <span className="mx-1.5 text-tinta-3">/</span>
        Carta de atualização de renda
      </p>
      <Card title="Carta de atualização de renda">
        <EmptyState icon={TriangleAlert}>{children}</EmptyState>
      </Card>
    </div>
  );
}

export default async function CartaPage({ params }: { params: Promise<{ contractId: string }> }) {
  const { contractId } = await params;
  const { supabase } = await getSession();

  const { data: contractData } = await supabase
    .from("contracts")
    .select("*")
    .eq("id", contractId)
    .maybeSingle();
  const contract = contractData as Contract | null;

  if (!contract) {
    return <NaoDisponivel>Este contrato não existe ou foi removido.</NaoDisponivel>;
  }
  if (contract.status !== "ativo") {
    return (
      <NaoDisponivel propertyId={contract.property_id}>
        Este contrato já está cessado. Só é possível gerar carta de atualização de renda para
        contratos ativos.
      </NaoDisponivel>
    );
  }

  const [propQ, ownersQ, landlordsQ, eligibility] = await Promise.all([
    supabase.from("properties").select("*").eq("id", contract.property_id).maybeSingle(),
    supabase.from("property_owners").select("*").eq("property_id", contract.property_id),
    supabase.from("landlords").select("*"),
    atualizacaoDoContrato(supabase, contract),
  ]);

  const property = linha<Property>(propQ, "properties");
  if (!property) {
    return <NaoDisponivel>Não foi possível encontrar a fração associada a este contrato.</NaoDisponivel>;
  }

  const owners = linhas<PropertyOwner>(ownersQ, "property_owners");
  const landlords = linhas<Landlord>(landlordsQ, "landlords");
  const landlordById = new Map(landlords.map((l) => [l.id, l]));
  // Vários proprietários na mesma fração: usa o de maior quota (decisão reportada
  // no relatório final da tarefa — não há regra de desempate além da quota).
  const chosenOwner = owners.slice().sort((a, b) => b.quota - a.quota)[0];
  const landlord = chosenOwner ? landlordById.get(chosenOwner.landlord_id) : undefined;

  if (!landlord) {
    return (
      <NaoDisponivel propertyId={property.id}>
        Esta fração não tem senhorio associado (ou a associação está incompleta). Associa um
        proprietário na ficha da fração antes de gerar a carta.
      </NaoDisponivel>
    );
  }

  if (!eligibility.podeEnviarCarta || !eligibility.coefficient || eligibility.suggestedRent === null || !eligibility.effectiveFrom) {
    return (
      <NaoDisponivel propertyId={property.id}>
        {eligibility.podeEnviarCarta
          ? "Ainda não foi publicado o coeficiente do ano em que a subida produz efeito."
          : eligibility.eligibleSince
          ? `Ainda é cedo: a renda só pode subir a partir de ${fmtDate(eligibility.eligibleSince)}. A carta faz-se nos 60 dias antes.`
          : "Não foi possível calcular a elegibilidade deste contrato: falta a data de início ou uma atualização de renda anterior."}
      </NaoDisponivel>
    );
  }

  const fracaoMorada =
    [property.address, property.postal_code, property.parish, property.municipality]
      .filter(Boolean)
      .join(", ") || property.name;

  // O TEXTO da carta vive em `lib/minutas.ts`, ao lado das outras minutas, e é o mesmo que
  // sai no .docx de `/api/minuta/renda/[id]`. Estava aqui em JSX e tinha de ser corrigido
  // em dois sítios de cada vez que uma frase mudasse.
  const todos = owners.slice().sort((x, y) => y.quota - x.quota)
    .flatMap((o) => landlordById.get(o.landlord_id) ?? []);
  const dados: MinutaDados = {
    senhorio: todos.map((l) => l.name).join(" e "), senhorioNif: todos.length === 1 ? landlord.nif : null,
    senhorios: todos.map((l) => ({ nome: l.name, nif: l.nif })), ...remetenteDosSenhorios(todos),
    inquilino: contract.tenant_name, inquilinoNif: contract.tenant_nif, morada: fracaoMorada,
    fracaoRef: property.address || property.name, contratoNo: contract.pf_contract_no,
    inicio: contract.start_date, renda: contract.rent, hoje: todayISO(),
  };
  const minuta = minutaAtualizacaoRenda(dados, {
    ano: eligibility.coefficient.year, coeficiente: eligibility.coefficient.coefficient,
    novaRenda: eligibility.suggestedRent, desde: eligibility.effectiveFrom,
  });

  return (
    <PapelImpresso
      migalhas={
        <>
          <Link href="/imoveis" className="hover:text-acao hover:underline">
            Frações
          </Link>
          <span className="mx-1.5">/</span>
          <Link href={`/fracoes/${property.id}`} className="hover:text-acao hover:underline">
            {property.name}
          </Link>
          <span className="mx-1.5">/</span>
          Carta de atualização de renda
        </>
      }
    >
        <FolhaDaCarta folha={montarFolha(minuta, dados)} />

        <p className="mt-16 text-xs leading-snug text-tinta-3">
          {minuta.nota} Carta gerada a partir dos dados do contrato; confirmar o enquadramento
          legal do contrato específico antes de enviar. Este conteúdo não constitui aconselhamento
          jurídico vinculativo.
        </p>
    </PapelImpresso>
  );
}
