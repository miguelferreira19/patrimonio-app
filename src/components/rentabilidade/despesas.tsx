import Link from "next/link";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { operationalPeriod, type OperationalQuery } from "@/lib/portfolio/operacional";
import { quotasDeclarantes, scopedExpense, AMBITO_LABEL, type Ambito } from "@/lib/gestao";
import { Barra, Bloco, Lede, Linha, Money, Pilulas, Seccao } from "@/components/kit";
import { OwnerSelection, ScopeFilters } from "@/components/gestao/operacional";
import { buttonClass } from "@/components/ui";
import { fmtDate, fmtEur, endOfMonthISO, monthLabel, todayISO } from "@/lib/format";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import { EXPENSE_CATEGORY_LABEL } from "@/lib/types";
import { periodoDasDespesas } from "./periodo";

type Query = OperationalQuery & { imovel?: string };
type Raw = Awaited<ReturnType<typeof getSnapshotComRaw>>["raw"];

/** As despesas de um período, com os filtros e o âmbito da query. */
function selecionar(raw: Raw, q: Query, scope: Ambito) {
  const period = operationalPeriod(q);
  const declarantes = quotasDeclarantes(raw.expenses, raw.owners);
  return raw.expenses
    .filter(
      (e) =>
        e.expense_date >= period.from &&
        e.expense_date <= endOfMonthISO(period.to) &&
        (!q.imovel || e.property_id === q.imovel) &&
        (!q.q ||
          `${e.description} ${e.category} ${raw.properties.find((p) => p.id === e.property_id)?.name}`
            .toLowerCase()
            .includes(q.q.toLowerCase())),
    )
    .map((e) => ({
      expense: e,
      ...scopedExpense(e, raw.owners, raw.landlords, scope, q.senhorio, declarantes),
    }))
    .filter((e) => scope !== "proprietario" || e.amount !== null)
    .sort((a, b) => b.expense.expense_date.localeCompare(a.expense.expense_date));
}
type Despesa = ReturnType<typeof selecionar>[number];

const soma = (l: Despesa[]) => l.reduce((n, e) => n + (e.amount ?? 0), 0);

/** Só o que a query já traz segue para o link; o ano corrente é o destino sem `de` nem `ate`. */
function destino(q: Query, ano: number, anoCorrente: number) {
  const p = new URLSearchParams({ tab: "despesas" });
  for (const k of ["imovel", "q", "ambito", "senhorio"] as const) {
    const v = q[k];
    if (v) p.set(k, v);
  }
  if (ano !== anoCorrente) {
    p.set("de", `${ano}-01`);
    p.set("ate", `${ano}-12`);
  }
  return `/financas?${p}`;
}

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const pedida = await searchParams;
  const { raw } = await getSnapshotComRaw();
  const hoje = todayISO();
  const q = periodoDasDespesas(pedida, hoje);
  const scope: Ambito = ["carteira", "proprietario"].includes(q.ambito ?? "")
    ? (q.ambito as Ambito)
    : "inteiro";
  const filtros = { q, landlords: raw.landlords, action: "/financas", hidden: { tab: "despesas", imovel: q.imovel ?? "" } };
  if (scope === "proprietario" && !raw.landlords.some((l) => l.id === q.senhorio))
    return <OwnerSelection title="Despesas" {...filtros} />;
  const anoCorrente = Number(hoje.slice(0, 4));
  const period = operationalPeriod(q);
  const ano = Number(period.from.slice(0, 4));
  const fim = period.to.slice(0, 7);
  const anoInteiro = period.from.slice(5, 7) === "01" &&
    (fim === `${ano}-12` || (ano === anoCorrente && fim === hoje.slice(0, 7)));
  const despesas = selecionar(raw, q, scope);
  const anos = [0, 1, 2, 3].map((n) => anoCorrente - n);
  // No ano corrente, menos do que no anterior quer dizer que ainda não chegou tudo.
  const anterior = anoInteiro && ano === anoCorrente && !q.q
    ? selecionar(raw, { ...q, de: `${ano - 1}-01`, ate: `${ano - 1}-12` }, scope) : [];
  const faltam = anterior.length > 0 && soma(despesas) < soma(anterior);
  const aviso = <PorConhecer ano={ano - 1} anterior={anterior} href={destino(pedida, ano - 1, anoCorrente)} parte={despesas.length > 0} />;
  return (
    <div className="space-y-6">
      <Lede nivel={2} title="Despesas" />
      <Pilulas
        ativo={anoInteiro ? String(ano) : ""}
        itens={anos.map((a) => ({ id: String(a), rotulo: String(a), href: destino(pedida, a, anoCorrente) }))}
      />
      <ScopeFilters {...filtros} ambito={false} />
      {despesas.length > 0 ? (
        <>
          <Total despesas={despesas} periodo={`${monthLabel(period.from)} a ${monthLabel(period.to)}`} scope={scope} />
          {faltam && aviso}
          <PorTipo despesas={despesas} />
          <Lista despesas={despesas} raw={raw} />
        </>
      ) : anoInteiro && ano === anoCorrente && !q.q ? (
        aviso
      ) : (
        <p className="vazio">{q.q ? "Nenhuma despesa corresponde aos filtros." : "Sem despesas registadas neste período."}</p>
      )}
      <Detalhes />
      <Link href="/financas?tab=impostos" className={buttonClass({ variant: "outline" })}>
        Ver impostos
      </Link>
    </div>
  );
}

function Total({ despesas, periodo, scope }: { despesas: Despesa[]; periodo: string; scope: Ambito }) {
  const conhecidas = despesas.filter((e) => e.amount !== null);
  return (
    <div className="space-y-2">
      <Bloco
        tom="neutro"
        rotulo={`Total, ${periodo}`}
        valor={conhecidas.length ? <Money value={soma(conhecidas)} decimals={2} escala="xl" className="text-inherit text-[length:inherit]" /> : "Por conhecer"}
        legenda={[
          despesas.length === 1 ? "1 despesa" : `${despesas.length} despesas`,
          scope !== "inteiro" && AMBITO_LABEL[scope],
          despesas.some((e) => e.estimated) && "inclui valores estimados",
        ].filter(Boolean).join(" · ")}
      />
      {conhecidas.length < despesas.length && (
        <p className="text-xs text-tinta-2">As despesas com quota desconhecida estão excluídas do total.</p>
      )}
    </div>
  );
}

function PorTipo({ despesas }: { despesas: Despesa[] }) {
  const tipos = Object.entries(EXPENSE_CATEGORY_LABEL)
    .map(([id, nome]) => ({ id, nome, valor: soma(despesas.filter((e) => e.expense.category === id)) }))
    .filter((t) => t.valor !== 0)
    .sort((a, b) => b.valor - a.valor);
  if (!tipos.length) return null;
  return (
    <Seccao titulo="Por tipo">
      <ul className="space-y-3">
        {tipos.map((t) => (
          <li key={t.id} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span>{t.nome}</span>
              <Money value={t.valor} decimals={2} />
            </div>
            <Barra parte={t.valor} total={tipos[0].valor} tom="tinta" />
          </li>
        ))}
      </ul>
    </Seccao>
  );
}

function Lista({ despesas, raw }: { despesas: Despesa[]; raw: Raw }) {
  const linha = ({ expense: e, amount, estimated }: Despesa) => {
    const fracao = raw.properties.find((p) => p.id === e.property_id);
    return (
      <li key={e.id}>
        <Linha
          titulo={e.description || EXPENSE_CATEGORY_LABEL[e.category]}
          sub={`${fmtDate(e.expense_date)} · ${fracao ? nomeDaFracao(fracao) : "Despesa geral"}`}
          valor={<Money value={amount} decimals={2} />}
          etiqueta={estimated ? "Estimado" : undefined}
        />
      </li>
    );
  };
  const resto = despesas.slice(10);
  return (
    <Seccao titulo="Despesa a despesa">
      <ul className="divide-y divide-regua">{despesas.slice(0, 10).map(linha)}</ul>
      {resto.length > 0 && (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-acao">
            {resto.length === 1 ? "Ver a outra" : `Ver as outras ${resto.length}`}
          </summary>
          <ul className="divide-y divide-regua">{resto.map(linha)}</ul>
        </details>
      )}
    </Seccao>
  );
}

/** O ano corrente sem despesas não é um ano de 0 €: as anuais só têm data a 31-12. */
function PorConhecer({ ano, anterior, href, parte }: { ano: number; anterior: Despesa[]; href: string; parte: boolean }) {
  const conhecidas = anterior.filter((e) => e.amount !== null);
  const nota = anterior.some((e) => e.estimated) ? " (inclui estimativas)" : "";
  return (
    <Bloco tom="futuro" rotulo="Despesas deste ano" valor={parte ? "Ainda não chegaram todas" : "Ainda por conhecer"}>
      <Link href={href} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
        {conhecidas.length ? `Em ${ano} foram ${fmtEur(soma(conhecidas), 2)}${nota}` : `Ver ${ano}`}
      </Link>
    </Bloco>
  );
}

function Detalhes() {
  return (
    <details className="text-sm text-tinta-2">
      <summary className="inline-flex min-h-11 cursor-pointer items-center">Detalhes</summary>
      <p className="max-w-[72ch]">
        Os dados vêm do Portal das Finanças e das recolhas. A parte de um proprietário já é a dele. Por
        inteiro, o valor só é reconstruído com a quota conhecida e fica como estimado. Uma despesa anual
        conta na data do registo, sem se repartir pelos meses. Orçamentos de manutenção não entram.
      </p>
    </details>
  );
}
