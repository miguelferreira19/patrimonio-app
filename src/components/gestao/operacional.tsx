// O EXTRATO mês a mês (V5) e os filtros de período/âmbito partilhados.
//
// Desde o plano de clareza (Fase 1) esta tabela já não é a página Cobranças: a Cobranças
// responde "quem deve"; isto responde "o que se passou com o contrato X no mês Y", para o
// administrador. Os estados são os MESMOS de todo o lado (monthcell.ts, ESTADO_MES_LABEL).

import Link from "next/link";
import { Badge, Button, Field, Input, Select, type BadgeTone } from "@/components/ui";
import { Linha } from "@/components/kit/linha";
import { Money } from "@/components/kit/money";
import { AMBITO_LABEL } from "@/lib/gestao";
import { ESTADO_MES_LABEL, type EstadoMes } from "@/lib/monthcell";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import { monthLabel, nomeProprio } from "@/lib/format";
import { nomeCurtoDaPessoa } from "@/lib/portfolio/nomes";
import type { OperationalQuery, operationalData } from "@/lib/portfolio/operacional";
import type { Landlord } from "@/lib/types";

const TOM_DO_ESTADO: Record<EstadoMes, BadgeTone> = {
  pago: "confirmado",
  atraso: "atencao",
  por_esclarecer: "neutro",
  por_receber: "neutro",
  sem_info: "futuro",
  fora: "neutro",
};

export function State({ state }: { state: EstadoMes }) {
  return <Badge tone={TOM_DO_ESTADO[state]}>{ESTADO_MES_LABEL[state]}</Badge>;
}

export function ScopeFilters({
  q,
  landlords,
  action,
  period = true,
  hidden = {},
  search = true,
  ambito = true,
  extrato = false,
}: {
  q: OperationalQuery;
  landlords: Landlord[];
  action: string;
  period?: boolean;
  hidden?: Record<string, string>;
  search?: boolean;
  /** Âmbito e proprietário: só no Extrato e na Projeção (admin). A família vê por inteiro. */
  ambito?: boolean;
  /** Estado e ordenação dos meses: só fazem sentido no Extrato. */
  extrato?: boolean;
}) {
  const esteMes = new Date().toISOString().slice(0, 7);
  return (
    <details open={q.ambito === "proprietario" && !q.senhorio} className="rounded-2xl border border-regua bg-carta p-4">
      <summary className="min-h-8 cursor-pointer text-sm font-semibold text-acao">
        Filtrar
      </summary>
      <form action={action} className="mt-4">
        {Object.entries(hidden).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {search && (
            <Field label="Pesquisar imóvel ou inquilino">
              <Input name="q" defaultValue={q.q} type="search" />
            </Field>
          )}
          {period && (
            <>
              <Field label="Desde o mês">
                <Input name="de" type="month" defaultValue={q.de ?? esteMes} required />
              </Field>
              <Field label="Até ao mês">
                <Input name="ate" type="month" defaultValue={q.ate ?? q.de ?? esteMes} required />
              </Field>
            </>
          )}
          {ambito && (<>
          <Field label="Âmbito dos valores">
            <Select name="ambito" defaultValue={q.ambito ?? "inteiro"}>
              {Object.entries(AMBITO_LABEL).map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Proprietário">
            <Select name="senhorio" defaultValue={q.senhorio ?? ""}>
              <option value="">Todos</option>
              {landlords.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </Select>
          </Field>
          </>)}
          {period && extrato && (
            <>
              <Field label="Estado">
                <Select name="estado" defaultValue={q.estado ?? ""}>
                  <option value="">Todos</option>
                  {Object.entries(ESTADO_MES_LABEL).map(([v, label]) => (
                    <option key={v} value={v}>{label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Ordenar por">
                <Select name="ordem" defaultValue={q.ordem ?? "imovel"}>
                  <option value="imovel">Imóvel e mês</option>
                  <option value="inquilino">Inquilino</option>
                  <option value="saldo">Valor em atraso</option>
                </Select>
              </Field>
            </>
          )}
          <Button type="submit">Aplicar filtros</Button>
        </div>
      </form>
    </details>
  );
}

const RECIBO: Record<"emitido" | "por_emitir" | "por_importar", string> = {
  emitido: "Recibo emitido",
  por_emitir: "Recibo por emitir",
  por_importar: "Recibos por importar",
};

type Dados = Awaited<ReturnType<typeof operationalData>>;
type LinhaDoExtrato = Dados["rows"][number];

/** A parte que conta no âmbito escolhido; null com quota desconhecida. */
const parte = (share: number | null, v: number) => (share === null ? null : v * share);

const TOTAIS = [
  { rotulo: "Recebido (líquido)", estado: null, sempre: true },
  { rotulo: `${ESTADO_MES_LABEL.atraso} no período`, estado: "atraso", sempre: true },
  { rotulo: ESTADO_MES_LABEL.por_receber, estado: "por_receber", sempre: false },
  { rotulo: ESTADO_MES_LABEL.sem_info, estado: "sem_info", sempre: false },
  { rotulo: ESTADO_MES_LABEL.por_esclarecer, estado: "por_esclarecer", sempre: false },
] as const;

export function TotaisDoExtrato({ rows }: { rows: LinhaDoExtrato[] }) {
  const totais = TOTAIS.map((t) => ({ ...t, valor: rows.reduce((n, { share, statement: s }) =>
    n + (t.estado === null ? s.recorded : s.status === t.estado ? s.pending : 0) * (share ?? 0), 0) }));
  return (
    <dl className="grid gap-4 border-y border-regua py-5 sm:grid-cols-3">
      {totais.filter((t) => t.sempre || t.valor > 0).map((t) => (
        <div key={t.rotulo}>
          <dt className="text-sm text-tinta-2">{t.rotulo}</dt>
          <dd className="mt-2">
            <Money value={t.valor} escala="xl" decimals={2} tom={t.estado === "atraso" && t.valor > 0 ? "perda" : "tinta"} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

type PropsDaLista = { data: Dados; mesHref: (contractId: string, month: string) => string };

/** Telemóvel: uma linha por contrato-mês; o valor é o recebido se pago, senão o que falta. */
function ListaDoExtrato({ data, mesHref }: PropsDaLista) {
  return (
    <ul className="divide-y divide-regua md:hidden">
      {data.rows.map(({ contract, property, share, statement: s }) => {
        const recebido = s.status === "pago" || s.status === "fora";
        const notas = [contract.status === "cessado" && "contrato cessado", share === null && "Quota desconhecida"];
        return (
          <li key={`${contract.id}/${s.month}`}>
            <Linha
              href={mesHref(contract.id, s.month)}
              titulo={`${data.snap.nomesCurtos[property.id] ?? nomeDaFracao(property)} · ${monthLabel(s.month)}`}
              sub={[nomeCurtoDaPessoa(contract.tenant_name), ...notas].filter(Boolean).join(" · ")}
              valor={<Money value={parte(share, recebido ? s.recorded : s.pending)} decimals={2} escala="lg"
                tom={s.status === "atraso" ? "perda" : "tinta"} />}
              etiqueta={<State state={s.status} />}
            />
          </li>
        );
      })}
    </ul>
  );
}

function FilaDoExtrato({ row, mesHref }: { row: LinhaDoExtrato; mesHref: PropsDaLista["mesHref"] }) {
  const { contract, property, share, statement: s } = row;
  const atraso = s.status === "atraso";
  return (
    <tr className="align-top hover:bg-vellum/50">
      <th scope="row" className="sticky left-0 z-10 bg-carta px-4 py-4 font-medium">
        <Link href={mesHref(contract.id, s.month)} className="text-acao underline-offset-4 hover:underline">
          {nomeDaFracao(property)}
        </Link>
        <p className="mt-1 text-xs font-normal text-tinta-2">
          {monthLabel(s.month)}
          {contract.status === "cessado" ? " · contrato cessado" : ""}
        </p>
      </th>
      <td className="px-4 py-4">{nomeProprio(contract.tenant_name)}</td>
      <td className="px-4 py-4"><Money value={parte(share, s.contracted)} decimals={2} /></td>
      <td className="px-4 py-4">
        <Money value={parte(share, s.recorded)} decimals={2} />
        {s.confirmed > 0 && <p className="mt-1 text-xs text-tinta-2">registado à mão</p>}
      </td>
      <td className="px-4 py-4">
        {atraso && <Money value={parte(share, s.pending)} decimals={2} tom="perda" />}
      </td>
      <td className="space-y-2 px-4 py-4">
        <State state={s.status} />
        {COM_VALOR_POR_PAGAR.includes(s.status) && s.pending > 0 && share !== null && (
          <p className="text-xs text-tinta-2"><Money value={s.pending * share} decimals={2} tom="tinta-2" /> sem recibo</p>
        )}
        <p className="text-xs text-tinta-2">{RECIBO[s.receiptState]}</p>
        {share === null && <p className="text-xs text-tinta-2">Quota desconhecida</p>}
      </td>
      <td className="px-4 py-4">
        <Link href={mesHref(contract.id, s.month)} className="text-acao hover:underline">
          Abrir o mês
        </Link>
      </td>
    </tr>
  );
}

const COM_VALOR_POR_PAGAR: EstadoMes[] = ["por_receber", "sem_info", "por_esclarecer"];

const COLUNAS = ["Imóvel / mês", "Inquilino", "Renda (ilíquida)", "Recebido (líquido)", "Em atraso", "Estado", "Próxima ação"];

function TabelaDoExtrato({ data, mesHref }: PropsDaLista) {
  return (
    <div className="hidden max-h-[70vh] overflow-auto rounded-2xl border border-regua bg-carta md:block">
      <table className="w-full min-w-[960px] text-left text-sm">
        <caption className="sr-only">Extrato por imóvel, contrato e mês. {AMBITO_LABEL[data.scope]}</caption>
        <thead className="sticky top-0 z-10 bg-vellum text-xs text-tinta-2">
          <tr>
            {COLUNAS.map((c, i) => (
              <th key={c} scope="col" className={i === 0 ? "sticky left-0 z-20 bg-vellum px-4 py-3 font-medium" : "px-4 py-3 font-medium"}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-regua">
          {data.rows.map((row) => (
            <FilaDoExtrato key={`${row.contract.id}/${row.statement.month}`} row={row} mesHref={mesHref} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OperationalTable({ data, q, back = "/rendas/extrato" }: { data: Dados; q: OperationalQuery; back?: string }) {
  const filtros = Object.entries(q).filter((e): e is [string, string] => typeof e[1] === "string");
  const contexto = `${back}?${new URLSearchParams(filtros)}`;
  const mesHref = (contractId: string, month: string) =>
    `/rendas/${contractId}?mes=${month.slice(0, 7)}&voltar=${encodeURIComponent(contexto)}`;
  if (!data.rows.length)
    return <p className="vazio">Nenhum registo corresponde aos filtros. Ajusta o período ou o estado.</p>;
  return (
    <>
      <ListaDoExtrato data={data} mesHref={mesHref} />
      <TabelaDoExtrato data={data} mesHref={mesHref} />
    </>
  );
}

export function OwnerSelection({
  title,
  q,
  landlords,
  action,
  hidden,
}: {
  title: string;
  q: OperationalQuery;
  landlords: Landlord[];
  action: string;
  hidden?: Record<string, string>;
}) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-tinta-2">
        Seleciona um proprietário para consultar a sua parte. Os totais ficam por calcular até essa escolha.
      </p>
      <ScopeFilters q={q} landlords={landlords} action={action} hidden={hidden} />
    </div>
  );
}
