import { redirect } from "next/navigation";
import { LandlordFormButton } from "@/components/forms";
import { Card, PageHeader, Table, Td, Th } from "@/components/ui";
import { Money } from "@/components/kit";
import { currentProperties } from "@/lib/calc";
import { expenseShare, quotaPctByProperty } from "@/lib/irs";
import { getSession } from "@/lib/data";
import { currentMonthKey, fmtEur } from "@/lib/format";
import { mascararIban } from "@/lib/validar";
import type {
  Contract,
  Expense,
  Landlord,
  Payment,
  Property,
  PropertyOwner,
  PropertyStatus,
} from "@/lib/types";
import { linhas } from "@/lib/supabase/dados";

export const dynamic = "force-dynamic";

// P0-2c: terrenos e imóveis vendidos não são portefólio corrente, por isso nunca chegam
// às contagens desta página (ver isCurrentProperty em calc.ts) — só estes três estados
// é que precisam de rótulo.
type CurrentStatus = Exclude<PropertyStatus, "terreno" | "vendido">;

const STATUS_LABEL: Record<CurrentStatus, string> = {
  arrendado: "arrendada",
  vago: "vaga",
  outro: "outro",
};

// Recebe o Record completo (é assim que as contagens saem do `status` da fração) mas
// percorre só os estados correntes — os outros já vêm filtrados a zero.
function statusSummary(counts: Partial<Record<PropertyStatus, number>>): string {
  const parts = (["arrendado", "vago", "outro"] as const)
    .filter((s) => (counts[s] ?? 0) > 0)
    .map((s) => `${counts[s]} ${STATUS_LABEL[s]}${counts[s]! > 1 ? "s" : ""}`);
  return parts.length > 0 ? parts.join(", ") : "sem frações";
}

export default async function SenhoriosPage() {
  const { supabase, isAdmin } = await getSession();

  // Admin-only com REDIRECT, nao com um cartao "area reservada": e a regra escrita no
  // CLAUDE.md e o que /analise e /inquilinos ja faziam. Tres paginas a divergir do documento
  // e o que faz o proximo a ler o repo confiar numa guarda que nao existe como pensa.
  if (!isAdmin) {
    redirect("/");
  }

  const year = currentMonthKey().slice(0, 4);
  const yearStart = `${year}-01-01`;

  const [landlordsQ, ownersQ, propsQ, contractsQ, paymentsQ, expensesQ] = await Promise.all([
    supabase.from("landlords").select("*").order("name"),
    supabase.from("property_owners").select("*"),
    supabase.from("properties").select("id,name,status"),
    supabase.from("contracts").select("*").eq("status", "ativo"),
    supabase.from("payments").select("*").gte("ref_month", yearStart),
    supabase.from("expenses").select("*").gte("expense_date", yearStart),
  ]);

  const landlords = linhas<Landlord>(landlordsQ, "landlords");
  const allOwners = linhas<PropertyOwner>(ownersQ, "property_owners");
  const properties = linhas<Pick<Property, "id" | "name" | "status">>(propsQ, "properties");
  const contracts = linhas<Contract>(contractsQ, "contracts");
  const payments = linhas<Payment>(paymentsQ, "payments");
  const expenses = linhas<Expense>(expensesQ, "expenses");

  // P0-2c: terrenos e imóveis vendidos ficam fora do que é retrato de hoje (frações por
  // senhorio, estado, renda ativa, quota média). O que receberam/gastaram este ano é
  // histórico de caixa e continua a contar no total da família, mais abaixo.
  const propertyById = new Map(currentProperties(properties).map((p) => [p.id, p]));
  const owners = allOwners.filter((o) => propertyById.has(o.property_id));
  const contractById = new Map(contracts.map((c) => [c.id, c]));

  // Frações por senhorio (Set dedupe-a automaticamente) + quotas (só informativo).
  const propsByLandlord = new Map<string, Set<string>>();
  const quotasByLandlord = new Map<string, number[]>();
  for (const o of owners) {
    const set = propsByLandlord.get(o.landlord_id) ?? new Set<string>();
    set.add(o.property_id);
    propsByLandlord.set(o.landlord_id, set);

    const quotas = quotasByLandlord.get(o.landlord_id) ?? [];
    quotas.push(o.quota ?? 100);
    quotasByLandlord.set(o.landlord_id, quotas);
  }

  // Renda ativa POR INTEIRO, por fração (soma se houver mais de um contrato ativo na mesma fração).
  const activeRentByProperty = new Map<string, number>();
  for (const c of contracts) {
    activeRentByProperty.set(c.property_id, (activeRentByProperty.get(c.property_id) ?? 0) + c.rent);
  }

  // Recebido/despesas YTD POR INTEIRO, por fração — usados SÓ no total da família. A linha
  // de cada senhorio usa a PARTE dele (ver quotaPorFracao/expenseShare mais abaixo): somar
  // o valor inteiro da fração a cada co-titular fazia o Ilídio ver o dobro da despesa que
  // pagou, numa fração que é 50/50 com o António.
  const receivedByProperty = new Map<string, number>();
  for (const p of payments) {
    const c = contractById.get(p.contract_id);
    if (!c) continue;
    receivedByProperty.set(c.property_id, (receivedByProperty.get(c.property_id) ?? 0) + p.amount);
  }
  const expensesByProperty = new Map<string, number>();
  // Despesas sem fração mas atribuídas a um senhorio (ex.: seguro pessoal): guardadas
  // por titular, para entrarem tanto na linha dele como no total da família.
  const expensesLandlordSemFracao = new Map<string, number>();
  let expensesSemAtribuicao = 0; // despesas sem fração nem senhorio
  for (const e of expenses) {
    if (e.property_id) {
      expensesByProperty.set(e.property_id, (expensesByProperty.get(e.property_id) ?? 0) + e.amount);
    } else if (e.landlord_id) {
      expensesLandlordSemFracao.set(
        e.landlord_id,
        (expensesLandlordSemFracao.get(e.landlord_id) ?? 0) + e.amount,
      );
    } else {
      expensesSemAtribuicao += e.amount;
    }
  }
  const expensesLandlordGeral = Array.from(expensesLandlordSemFracao.values()).reduce(
    (a, b) => a + b,
    0,
  );

  interface LandlordVM {
    landlord: Landlord;
    nProps: number;
    statusCounts: Partial<Record<Property["status"], number>>;
    expectedMonthly: number;
    /** Caixa do ano, POR INTEIRO, das frações deste titular. Numa fração partilhada
     *  conta a 100% para CADA titular — é a ótica de família (valores por inteiro,
     *  nunca repartidos por quota). Por isso estas colunas NÃO somam ao total da
     *  família, e a nota no fim da página di-lo. */
    receivedYtd: number;
    expensesYtd: number;
    quotaAvg: number | null;
  }

  // Caixa por titular sobre TODAS as frações que possui, incluindo vendidas e terrenos:
  // dinheiro que entrou é histórico, não retrato de hoje (o mesmo critério do total da
  // família, mais abaixo). As colunas de retrato (frações, estado, renda, quota) usam
  // `owners`, já filtrado por currentProperties.
  const allPropsByLandlord = new Map<string, Set<string>>();
  for (const o of allOwners) {
    const set = allPropsByLandlord.get(o.landlord_id) ?? new Set<string>();
    set.add(o.property_id);
    allPropsByLandlord.set(o.landlord_id, set);
  }
  const rows: LandlordVM[] = landlords.map((l) => {
    const propIds = Array.from(propsByLandlord.get(l.id) ?? []);
    const statusCounts: Partial<Record<Property["status"], number>> = {};
    let expectedMonthly = 0;
    for (const pid of propIds) {
      const st = propertyById.get(pid)?.status ?? "outro";
      statusCounts[st] = (statusCounts[st] ?? 0) + 1;
      expectedMonthly += activeRentByProperty.get(pid) ?? 0;
    }
    const quotas = quotasByLandlord.get(l.id) ?? [];
    const quotaAvg = quotas.length > 0 ? quotas.reduce((a, b) => a + b, 0) / quotas.length : null;

    // A PARTE deste senhorio, não o valor inteiro da fração. A renda vai pela quota; a
    // despesa vai pela regra única do irs.ts (linha com senhorio = a parte dele, linha sem
    // senhorio = conta da família repartida). `apenasRegistadas: false` porque aqui é
    // análise de carteira: uma despesa espelhada de um comproprietário é a melhor
    // estimativa que existe para quem não tem dados próprios — ao Anexo F é que não vai.
    const quotaPorFracao = quotaPctByProperty(allOwners, l.id);
    let receivedYtd = 0;
    for (const pid of allPropsByLandlord.get(l.id) ?? []) {
      const quota = (quotaPorFracao.get(pid) ?? 100) / 100;
      receivedYtd += (receivedByProperty.get(pid) ?? 0) * quota;
    }
    const expensesYtd = expenses.reduce(
      (acc, e) =>
        acc +
        expenseShare(e, l.id, e.property_id ? quotaPorFracao.get(e.property_id) : undefined, {
          apenasRegistadas: false,
        }),
      0,
    );

    return {
      landlord: l,
      nProps: propIds.length,
      statusCounts,
      expectedMonthly,
      receivedYtd,
      expensesYtd,
      quotaAvg,
    };
  });

  // ---- Total família: somado diretamente sobre as frações distintas (não sobre as
  // linhas por senhorio, que se somadas duplicariam as frações partilhadas). ----
  const familyPropertyIds = new Set(owners.map((o) => o.property_id));
  let rendaFamilia = 0;
  for (const pid of familyPropertyIds) {
    rendaFamilia += activeRentByProperty.get(pid) ?? 0;
  }

  // O recebido/despesas do ano correm sobre TODAS as frações da família, incluindo as
  // que entretanto foram vendidas: é dinheiro que já entrou e saiu, não uma métrica de
  // hoje (P0-2c tira-as do retrato corrente, não do histórico).
  const allFamilyPropertyIds = new Set(allOwners.map((o) => o.property_id));
  let recebidoFamilia = 0;
  let despesasFamilia = 0;
  for (const pid of allFamilyPropertyIds) {
    recebidoFamilia += receivedByProperty.get(pid) ?? 0;
    despesasFamilia += expensesByProperty.get(pid) ?? 0;
  }
  despesasFamilia += expensesLandlordGeral;
  const liquidoFamilia = recebidoFamilia - despesasFamilia;
  const nForaDoCorrente = allFamilyPropertyIds.size - familyPropertyIds.size;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Senhorios"
        description="Frações e renda mensal por inteiro (ótica de família): uma fração partilhada conta uma vez no total. Recebido, despesas e líquido de cada senhorio são a PARTE dele, pela quota. O total da família está na última linha."
        actions={isAdmin && <LandlordFormButton />}
      />

      <Card>
        {/* Desktop/tablet */}
        <div className="hidden md:block">
          <Table>
            <thead>
              <tr>
                <Th>Senhorio</Th>
                <Th>NIF</Th>
                <Th className="text-right">Frações</Th>
                <Th>Por estado</Th>
                <Th className="text-right">Renda mensal (por inteiro)</Th>
                <Th className="text-right">Recebido {year} (parte)</Th>
                <Th className="text-right">Despesas {year} (parte)</Th>
                <Th className="text-right">Líquido {year} (parte)</Th>
                <Th className="text-right">Quota média</Th>
                {isAdmin && <Th />}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.landlord.id} className="hover:bg-vellum">
                  <Td className="font-medium">
                    {r.landlord.name}
                    {r.landlord.iban && <span className="block font-mono text-xs font-normal text-tinta-3">{mascararIban(r.landlord.iban)}</span>}
                  </Td>
                  <Td className="font-mono text-xs">{r.landlord.nif ?? "n/d"}</Td>
                  <Td className="text-right tabular-nums">{r.nProps}</Td>
                  <Td className="text-xs text-tinta-3">{statusSummary(r.statusCounts)}</Td>
                  <Td className="text-right tabular-nums">{fmtEur(r.expectedMonthly)}</Td>
                  <Td className="text-right"><Money value={r.receivedYtd} /></Td>
                  <Td className="text-right">
                    <Money value={r.expensesYtd > 0 ? -r.expensesYtd : 0} tom={r.expensesYtd > 0 ? "perda" : "tinta-2"} />
                  </Td>
                  <Td className="text-right">
                    <Money value={r.receivedYtd - r.expensesYtd} />
                  </Td>
                  <Td className="text-right tabular-nums text-tinta-3">
                    {r.quotaAvg !== null ? `${Math.round(r.quotaAvg)}%` : "n/d"}
                  </Td>
                  {isAdmin && (
                    <Td>
                      <LandlordFormButton landlord={r.landlord} />
                    </Td>
                  )}
                </tr>
              ))}
              <tr className="bg-vellum font-semibold">
                <Td className="border-t border-regua">Total família</Td>
                <Td className="border-t border-regua" />
                <Td className="border-t border-regua text-right tabular-nums">{familyPropertyIds.size}</Td>
                <Td className="border-t border-regua" />
                <Td className="border-t border-regua text-right tabular-nums">{fmtEur(rendaFamilia)}</Td>
                <Td className="border-t border-regua text-right tabular-nums">{fmtEur(recebidoFamilia)}</Td>
                <Td className="border-t border-regua text-right tabular-nums text-perda">
                  {despesasFamilia > 0 ? `−${fmtEur(despesasFamilia)}` : fmtEur(0)}
                </Td>
                <Td className="border-t border-regua text-right tabular-nums text-tinta">
                  {fmtEur(liquidoFamilia)}
                </Td>
                <Td className="border-t border-regua" />
                {isAdmin && <Td className="border-t border-regua" />}
              </tr>
            </tbody>
          </Table>
        </div>

        {/* Mobile: um cartão por senhorio + cartão de total no fim. */}
        <div className="space-y-2 md:hidden">
          {rows.map((r) => (
            <div key={r.landlord.id} className="rounded-lg border border-regua bg-carta p-3 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-tinta">{r.landlord.name}</p>
                  <p className="font-mono text-xs text-tinta-3">{r.landlord.nif ?? "n/d"}</p>
                  {r.landlord.iban && <p className="font-mono text-xs text-tinta-3">{mascararIban(r.landlord.iban)}</p>}
                </div>
                {isAdmin && <LandlordFormButton landlord={r.landlord} />}
              </div>
              <p className="mt-1 text-xs text-tinta-3">
                {r.nProps} {r.nProps === 1 ? "fração" : "frações"} · {statusSummary(r.statusCounts)}
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                <div>
                  <p className="text-xs text-tinta-3">Renda mensal (por inteiro)</p>
                  <p className="tabular-nums font-medium text-tinta">{fmtEur(r.expectedMonthly)}</p>
                </div>
                <div>
                  <p className="text-xs text-tinta-3">Quota média</p>
                  <p className="tabular-nums text-tinta-2">
                    {r.quotaAvg !== null ? `${Math.round(r.quotaAvg)}%` : "n/d"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-tinta-3">Recebido {year}</p>
                  <Money value={r.receivedYtd} />
                </div>
                <div>
                  <p className="text-xs text-tinta-3">Despesas {year}</p>
                  <Money value={r.expensesYtd > 0 ? -r.expensesYtd : 0} tom={r.expensesYtd > 0 ? "perda" : "tinta-2"} />
                </div>
                <div>
                  <p className="text-xs text-tinta-3">Líquido {year}</p>
                  <Money value={r.receivedYtd - r.expensesYtd} />
                </div>
              </div>
            </div>
          ))}

          <div className="rounded-lg border border-regua-forte bg-vellum p-3">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-tinta">Total família</p>
              <p className="tabular-nums text-sm text-tinta-2">{familyPropertyIds.size} frações</p>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
              <div>
                <p className="text-xs text-tinta-3">Renda mensal</p>
                <p className="tabular-nums font-medium text-tinta">{fmtEur(rendaFamilia)}</p>
              </div>
              <div>
                <p className="text-xs text-tinta-3">Recebido {year}</p>
                <p className="tabular-nums font-medium text-tinta">{fmtEur(recebidoFamilia)}</p>
              </div>
              <div>
                <p className="text-xs text-tinta-3">Despesas {year}</p>
                <p className="tabular-nums font-medium text-perda">
                  {despesasFamilia > 0 ? `−${fmtEur(despesasFamilia)}` : fmtEur(0)}
                </p>
              </div>
              <div>
                <p className="text-xs text-tinta-3">Líquido {year}</p>
                <p className="tabular-nums font-medium text-tinta">{fmtEur(liquidoFamilia)}</p>
              </div>
            </div>
          </div>
        </div>
        <p className="mt-2 text-xs text-tinta-2">
          Nota: as frações e a renda mensal de cada senhorio são POR INTEIRO. Uma fração com
          dois titulares conta a 100% na linha de cada um, por isso essas colunas somadas dão
          mais do que o total da família. O recebido, as despesas e o líquido são a PARTE de
          cada um, pela quota.
        </p>
        {nForaDoCorrente > 0 && (
          <p className="mt-2 text-xs text-tinta-2">
            Nota: {nForaDoCorrente} {nForaDoCorrente === 1 ? "fração" : "frações"} (terrenos, rústicos ou já
            vendidas) não contam nas frações, nos estados nem na renda mensal. O que receberam e
            custaram em {year} continua incluído no total da família.
          </p>
        )}
        {expensesSemAtribuicao > 0 && (
          <p className="mt-2 text-xs text-tinta-3">
            Nota: {fmtEur(expensesSemAtribuicao)} de despesas gerais (sem fração/senhorio) não
            estão incluídas no total.
          </p>
        )}
      </Card>
    </div>
  );
}
