import { endOfMonthISO, monthLabel } from "@/lib/format";
import { somarDias, type PrazoDoAno } from "@/lib/portfolio/agenda";
import { rendasBaratas } from "@/lib/portfolio/baratas";
import { calendarioDaCarteira, porData } from "@/lib/portfolio/calendario";
import { cartaSugerida, ROTULO_DA_CARTA_SUGERIDA } from "@/lib/portfolio/carta-sugerida";
import { cobrancas, type DevedorACobrar } from "@/lib/portfolio/cobrar";
import { feitosDaCarteira } from "@/lib/portfolio/feito";
import { rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { construirFila, UNIDADE_LABEL, type Insight } from "@/lib/portfolio/insights";
import type { RawData } from "@/lib/portfolio/load";
import { nomeCurtoDaPessoa } from "@/lib/portfolio/nomes";
import type { Snapshot } from "@/lib/portfolio/snapshot";

export type GrupoDeTarefa = "cobrar" | "prazos" | "dados";
export type TarefaDoInicio = {
  id: string; grupo: GrupoDeTarefa; titulo: string; href: string; sub?: string;
  /** Data limite; null quando não há nenhuma. */
  dia: string | null;
  /** Em vez da data: "Já" (quanto antes) ou "Este mês". */
  quando?: string;
  valor?: number | null; divida?: boolean; estimado?: boolean; unidade?: string;
};
/** Linhas do "A fazer" no Início; o resto vai para /tarefas. */
export const LINHAS_NO_INICIO = 3;
/** Um IMI de maio não é "a fazer" em dezembro. */
const DIAS_NO_INICIO = 30, DIAS_NAS_TAREFAS = 90;

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const diaCurto = (iso: string) => `${Number(iso.slice(8, 10))} ${monthLabel(iso, false)}`;

/** Só com as cartas que faltam enviar: um inquilino com dois contratos pode já ter uma feita. */
function porEnviarDe(d: DevedorACobrar): DevedorACobrar {
  const cartas = d.cartas.filter((c) => c.feitaEm === null);
  const meses = Math.max(...cartas.map((c) => c.meses));
  return { ...d, cartas, meses, tipo: cartaSugerida(meses), divida: cartas.reduce((s, c) => s + c.divida, 0) };
}

const cobrar = (d: DevedorACobrar): TarefaDoInicio => ({
  id: `carta:${d.chave}`, grupo: "cobrar", dia: null, href: rotaDoInquilino(d.chave),
  titulo: `Enviar ${ROTULO_DA_CARTA_SUGERIDA[d.tipo]} a ${nomeCurtoDaPessoa(d.nome)}`,
  sub: `${contar(d.meses, "mês", "meses")} em atraso`, valor: d.divida, divida: true,
});

/** No Início, numa linha: os nomes já estão logo acima, em "quem deve". */
function cobrarNumaLinha(porEnviar: DevedorACobrar[], hoje: string): TarefaDoInicio[] {
  if (porEnviar.length === 0) return [];
  if (porEnviar.length === 1) return [{ ...cobrar(porEnviar[0]), dia: hoje, quando: "Já", valor: undefined }];
  const interpelacoes = porEnviar.filter((d) => d.tipo === "interpelacao").length;
  const lembretes = porEnviar.length - interpelacoes;
  return [{
    id: "cartas-de-cobranca", grupo: "cobrar", dia: hoje, quando: "Já", href: "/cartas",
    titulo: `Enviar cartas de cobrança a ${porEnviar.length} inquilinos`,
    sub: [interpelacoes && contar(interpelacoes, "interpelação", "interpelações"),
      lembretes && contar(lembretes, "lembrete", "lembretes")].filter(Boolean).join(" e "),
  }];
}

/** As cartas de subida que já podem sair, numa linha, com o prazo da primeira. */
function cartasDeSubida(snap: Snapshot): TarefaDoInicio[] {
  const feitos = feitosDaCarteira(snap.insightState);
  const cartas = rendasBaratas(snap).cartas.filter((c) => !feitos.has(c.chaveFeito));
  if (cartas.length === 0) return [];
  const ja = cartas.filter((c) => c.enviarAte === null).length;
  const confirmar = cartas.filter((c) => c.semRecibosDesde !== null).length;
  const primeira = cartas.find((c) => c.enviarAte !== null)?.enviarAte;
  return [{
    id: "cartas-de-subida", grupo: "prazos", href: "/financas?tab=baratas",
    dia: cartas[0].enviarAte ?? snap.hoje, quando: ja > 0 ? "Já" : undefined,
    titulo: cartas.length === 1 ? `Enviar carta de subida de renda a ${nomeCurtoDaPessoa(cartas[0].inquilino)}`
      : `Enviar ${cartas.length} cartas de subida de renda`,
    sub: [ja > 0 && primeira && `${ja} já. Das outras, a primeira até ${diaCurto(primeira)}.`,
      confirmar > 0 && (cartas.length === 1 ? "Confirma primeiro a renda: está sem recibos."
        : `Confirma primeiro a renda em ${confirmar}: ${confirmar === 1 ? "está" : "estão"} sem recibos.`)].filter(Boolean).join(" ") || undefined,
    valor: cartas.reduce((s, c) => s + Math.round((c.nova - c.renda) * 1200), 0) / 100, unidade: "a mais por ano",
  }];
}

/** O mesmo calendário das Finanças, só com o que falta fazer. */
export function prazosDoInicio(snap: Snapshot, raw: RawData): PrazoDoAno[] {
  return calendarioDaCarteira(snap, raw).filter((p) => p.dia >= snap.hoje && !p.feito);
}

/** Uma linha por data. As cartas de subida têm linha própria. */
function datas(prazos: PrazoDoAno[]): TarefaDoInicio[] {
  return porData(prazos.filter((p) => p.tipo !== "renda")).map((d) => ({
    id: `data:${d.dia}`, grupo: "prazos", dia: d.dia, titulo: d.titulo, href: "/financas?tab=calendario",
    valor: d.valor, estimado: d.estimado && d.valor !== null,
    sub: d.porSaber > 0 ? d.valor === null ? "valor por saber" : `mais ${contar(d.porSaber, "valor", "valores")} por saber` : undefined,
  }));
}

function daFila(i: Insight, snap: Snapshot): TarefaDoInicio {
  const prazo = i.kind === "recibo_por_emitir" ? { dia: endOfMonthISO(snap.hoje), quando: "Este mês" }
    : i.kind === "contrato_a_terminar"
      ? { dia: snap.contratosATerminar.flatMap((c) => c.contract.end_date ?? []).sort()[0] ?? null } : null;
  return {
    id: `${i.kind}:${i.subject ?? ""}`, grupo: prazo ? "prazos" : "dados", titulo: i.titulo,
    href: i.acoes[0]?.href ?? "/tarefas", dia: null, ...prazo,
    valor: i.unidade === "sem_valor" ? null : i.euros, unidade: UNIDADE_LABEL[i.unidade], estimado: i.confianca !== "medido",
  };
}

const porPrazo = (a: TarefaDoInicio, b: TarefaDoInicio) => (a.dia ?? "9999").localeCompare(b.dia ?? "9999");

/** `todas`: a lista inteira de /tarefas (com a fila do admin), por Cobrar, Prazos e Dados.
 *  Sem isso, as `LINHAS_NO_INICIO` mais urgentes: o que é para já e os prazos a 30 dias. */
export function tarefasDoInicio(
  snap: Snapshot, prazos: PrazoDoAno[], isAdmin: boolean, todas = false,
): TarefaDoInicio[] {
  const porEnviar = cobrancas(snap).filter((d) => !d.feito).map(porEnviarDe);
  const subida = cartasDeSubida(snap), calendario = datas(prazos);
  const ate = (dias: number) => calendario.filter((t) => t.dia! <= somarDias(snap.hoje, dias));
  if (!todas) return [...cobrarNumaLinha(porEnviar, snap.hoje), ...subida, ...ate(DIAS_NO_INICIO)]
    .sort(porPrazo).slice(0, LINHAS_NO_INICIO);
  const fila = isAdmin ? construirFila(snap).itens.filter((i) => i.grupo !== "poupar" && i.kind !== "atraso")
    .map((i) => daFila(i, snap)) : [];
  const proximas = ate(DIAS_NAS_TAREFAS);
  return [...porEnviar.map(cobrar),
    ...[...subida, ...(proximas.length ? proximas : calendario.slice(0, 1)), ...fila.filter((t) => t.grupo === "prazos")].sort(porPrazo),
    ...fila.filter((t) => t.grupo === "dados")];
}
