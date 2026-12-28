import type { ReactNode } from "react";
import { Linha, Money, Seccao } from "@/components/kit";
import { fmtDate, fmtEur, monthLabel } from "@/lib/format";
import { MINUTAS } from "@/lib/minutas";
import type { SubidaPossivel } from "@/lib/portfolio/baratas";
import { cobrancas, type DevedorACobrar } from "@/lib/portfolio/cobrar";
import type { Feitos } from "@/lib/portfolio/feito";
import { rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { nomeCurtoDaPessoa } from "@/lib/portfolio/nomes";
import type { Ativo, Snapshot } from "@/lib/portfolio/snapshot";
import { GerarSubidas } from "./acoes";

const LINHAS = "stagger divide-y divide-regua";

function Geradas({ n, children }: { n: number; children: ReactNode }) {
  if (n === 0) return null;
  return <details>
    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">Já geradas {n}</summary>
    <div className="divide-y divide-regua">{children}</div>
  </details>;
}

function linhaDoDevedor(snap: Snapshot, d: DevedorACobrar) {
  const fracoes = [...new Set(d.cartas.map((c) => snap.nomesCurtos[c.propertyId!]))].join(", ");
  const [c] = d.cartas, tipo = d.feito ? c.tipoFeito! : d.tipo;
  const gerada = d.feito ? d.cartas.map((x) => x.feitaEm!).sort().at(-1)! : null;
  return <Linha key={d.chave} titulo={nomeCurtoDaPessoa(d.nome)} tom={gerada ? "tinta" : "perda"}
    href={d.cartas.length === 1 ? `/cartas/${tipo}/${c.contratoId}` : rotaDoInquilino(d.chave)}
    sub={`${fracoes} · ${d.meses === 1 ? "1 mês" : `${d.meses} meses`} em atraso`}
    valor={<Money value={d.divida} tom="perda" />}
    etiqueta={gerada ? `Gerada a ${fmtDate(gerada)}` : MINUTAS[tipo].label} />;
}

export function ListaCobranca({ snap }: { snap: Snapshot }) {
  const lista = cobrancas(snap);
  const porGerar = lista.filter((d) => !d.feito), geradas = lista.filter((d) => d.feito);
  return <Seccao titulo="Cobrança">
    {lista.length === 0 && <div className="vazio rounded-2xl bg-carta p-5 text-sm">Tudo em dia</div>}
    {porGerar.length > 0 && <div className={LINHAS}>{porGerar.map((d) => linhaDoDevedor(snap, d))}</div>}
    <Geradas n={geradas.length}>{geradas.map((d) => linhaDoDevedor(snap, d))}</Geradas>
  </Seccao>;
}

function linhaDeSubida(snap: Snapshot, s: SubidaPossivel, gerada: string | undefined) {
  const id = snap.correntes.find((a) => a.activeContract?.id === s.contratoId)!.property.id;
  return <Linha key={s.contratoId} href={`/carta/${s.contratoId}`} titulo={nomeCurtoDaPessoa(s.inquilino)}
    sub={`${snap.nomesCurtos[id]} · de ${fmtEur(s.renda, Number.isInteger(s.renda) ? 0 : 2)}`}
    valor={<><Money value={s.nova} decimals={2} /><span className="text-[13px] font-medium text-tinta-2"> /mês</span></>}
    etiqueta={gerada ? `Gerada a ${fmtDate(gerada)}` : s.enviarAte ? `Enviar até ${fmtDate(s.enviarAte)}` : "Já pode sair"}>
    {!gerada && s.emAtraso && <p className="text-[13px] font-semibold text-perda">Tem rendas em atraso</p>}
    {!gerada && s.semRecibosDesde && <p className="text-[13px] text-tinta-2">
      Confirmar primeiro: sem recibos desde {monthLabel(s.semRecibosDesde).toLowerCase()}
    </p>}
  </Linha>;
}

export function ListaSubidas({ snap, cartas, feitos, conjunto, isAdmin }: {
  snap: Snapshot; cartas: SubidaPossivel[]; feitos: Feitos;
  conjunto: { incluidas: SubidaPossivel[]; fora: string | null }; isAdmin: boolean;
}) {
  if (cartas.length === 0) return null;
  const porGerar = cartas.filter((c) => !feitos.has(c.chaveFeito));
  const geradas = cartas.filter((c) => feitos.has(c.chaveFeito));
  const { incluidas, fora } = conjunto;
  return <Seccao titulo="Subir a renda">
    {incluidas.length >= 2 && <div className="mb-2 space-y-1">
      <GerarSubidas isAdmin={isAdmin} chaves={incluidas.map((c) => c.chaveFeito)}
        href={`/api/minuta/subidas?c=${incluidas.map((c) => c.contratoId).join(",")}`} />
      {fora && <p className="text-[13px] text-tinta-2">{fora}</p>}
    </div>}
    <div className={LINHAS}>{porGerar.map((s) => linhaDeSubida(snap, s, undefined))}</div>
    <Geradas n={geradas.length}>{geradas.map((s) => linhaDeSubida(snap, s, feitos.get(s.chaveFeito)))}</Geradas>
  </Seccao>;
}

/** Contratos ativos com termo por vir, do mais próximo para o mais distante. */
export function contratosATerminar(snap: Snapshot) {
  const fim = (a: Ativo) => a.activeContract?.expected_end_date ?? a.activeContract?.end_date ?? "";
  return snap.correntes.filter((a) => fim(a) >= snap.hoje.slice(0, 10))
    .map((a) => ({ ativo: a, fim: fim(a) })).sort((x, y) => x.fim.localeCompare(y.fim));
}

export function ListaFimDoContrato({ snap }: { snap: Snapshot }) {
  const lista = contratosATerminar(snap);
  if (lista.length === 0) return null;
  return <Seccao titulo="Fim do contrato">
    <div className={LINHAS}>{lista.map(({ ativo, fim }) => <Linha key={ativo.activeContract!.id}
      href={`/cartas/oposicao/${ativo.activeContract!.id}`} titulo={nomeCurtoDaPessoa(ativo.activeContract!.tenant_name)}
      sub={`${snap.nomesCurtos[ativo.property.id]} · termina a ${fmtDate(fim)}`} etiqueta={MINUTAS.oposicao.label} />)}</div>
  </Seccao>;
}
