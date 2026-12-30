import { arredondarValor } from "@/lib/portfolio/valor";
import type { Area } from "@/lib/portfolio/graficos";
import { estaVaga, ocupadaSemContrato, type ResumoPredio } from "@/lib/portfolio/imoveis";
import { emAtrasoDaCarteira } from "@/lib/portfolio/insights";
import { nomeCurtoDoPredio } from "@/lib/portfolio/nomes";
import type { Ativo, Snapshot } from "@/lib/portfolio/snapshot";
import { addMonthsKey, fmtEur, fmtPct } from "@/lib/format";
import { DEBT_CAP_MONTHS } from "@/lib/arrears";

export const destinoDoPredio = (p: ResumoPredio) => `/imoveis/${encodeURIComponent(p.chave)}`;

/** A mesma cor no mapa e na barra do cartão. */
export const tomDoPredio = (p: ResumoPredio) =>
  p.divida > 0 ? "perda" : p.baratas > 0 ? "futuro" : p.renda === 0 ? "neutro" : "tinta";

export const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function areaDoPredio(p: ResumoPredio, nome: string): Omit<Area, "valor"> {
  const detalhe = [
    contar(p.fracoes.length, "fração", "frações"),
    p.renda > 0 && `renda ${fmtEur(p.renda)} por mês`,
    p.valor.rendimento !== null && `rende ${fmtPct(p.valor.rendimento, 1)} por ano`,
  ].filter(Boolean).join(" · ");
  return { id: p.chave, nome, tom: tomDoPredio(p), detalhe, href: destinoDoPredio(p) };
}

/** O mapa pelo valor, sem terrenos nem vendidos, e só com o que entra no total: com casas, um prédio só de lojas fica fora. A renda por prédio vê-se em Finanças, Concentração. */
export function vistasDoMapa(predios: ResumoPredio[], nomes: Record<string, string>) {
  const todos = predios.filter((p) => p.tipo !== "terrenos" && p.estado !== "vendido");
  const haCasas = todos.some((p) => p.valor.fonte === "mercado");
  const lista = haCasas ? todos.filter((p) => p.valor.fonte === "mercado") : todos;
  return [{ id: "valor", rotulo: "Valor", areas: lista.map((p) => ({ ...areaDoPredio(p, nomes[p.chave]), valor: arredondarValor(p.valor.valor) })) }];
}

export type Selo = { texto: string; tom: "perda" | "futuro" | "neutro" | "confirmado" };

/** Os selos de um prédio: "2 em atraso", "sem recibos", "1 vaga", "sem contrato na app" ou "em dia". */
export function selosDoPredio(p: ResumoPredio): Selo[] {
  const selos: Selo[] = [];
  if (p.fracoesEmAtraso > 0) selos.push({ texto: `${p.fracoesEmAtraso} em atraso`, tom: "perda" });
  if (p.recibosParados) selos.push({ texto: "sem recibos", tom: "neutro" });
  if (p.vagas > 0) selos.push({ texto: `${p.vagas} ${p.vagas === 1 ? "vaga" : "vagas"}`, tom: "neutro" });
  if (p.ocupadas > 0) selos.push({ texto: "sem contrato na app", tom: "neutro" });
  if (selos.length === 0) selos.push({ texto: p.correntes === 0 ? "sem frações arrendáveis" : "em dia", tom: "confirmado" });
  if (p.baratas > 0) selos.push({ texto: contar(p.baratas, "renda barata", "rendas baratas"), tom: "futuro" });
  return selos;
}

/** Chave do prédio -> nome curto (n.º 46). Uma casa sozinha usa o nome da fração, que já é único;
 *  dois prédios que ficassem com o mesmo nome curto mantêm o completo. */
export function nomesDosPredios(predios: ResumoPredio[], nomesCurtos: Record<string, string>): Record<string, string> {
  const curto = (p: ResumoPredio) => (p.tipo !== "terrenos" && p.fracoes.length === 1
    ? nomesCurtos[p.fracoes[0].property.id] : null) ?? nomeCurtoDoPredio(p.nome);
  const vezes = new Map<string, number>();
  for (const p of predios) vezes.set(curto(p), (vezes.get(curto(p)) ?? 0) + 1);
  return Object.fromEntries(predios.map((p) => [p.chave, vezes.get(curto(p))! > 1 ? p.nome : curto(p)]));
}

export type EstadoDaFracao = "em_atraso" | "em_dia" | "sem_informacao" | "ocupada" | "vaga" | "uso_proprio" | "terreno" | "vendida";
export const ESTADO_DA_FRACAO: Record<EstadoDaFracao, string> = {
  em_atraso: "Em atraso", em_dia: "Em dia", sem_informacao: "Sem informação",
  ocupada: "Arrendada, sem contrato na app", vaga: "Vaga", uso_proprio: "Uso próprio", terreno: "Terreno", vendida: "Vendida",
};

export type AtrasoDoContrato = { contractId: string; divida: number; meses: string[] };

/** Fração -> os contratos dela que devem, com os meses em falta ("YYYY-MM-01"), da mesma lista que o
 *  Início. Com dois contratos sobrepostos, a dívida fica no nome de quem deve. */
export function atrasosPorFracao(snap: Snapshot): Map<string, AtrasoDoContrato[]> {
  const out = new Map<string, AtrasoDoContrato[]>();
  for (const r of emAtrasoDaCarteira(snap)) {
    const fim = r.months24[r.months24.length - 1].month, n = Math.min(r.streak, DEBT_CAP_MONTHS);
    const meses = Array.from({ length: n }, (_, i) => addMonthsKey(fim, i - n + 1));
    out.set(r.propertyId, [...(out.get(r.propertyId) ?? []), { contractId: r.contractId, divida: r.debt, meses }]);
  }
  return out;
}

export function estadoDaFracao(a: Ativo, snap: Snapshot, atrasos: Map<string, AtrasoDoContrato[]>): EstadoDaFracao {
  const c = a.activeContract;
  if (!c) return a.property.status === "vendido" ? "vendida" : ocupadaSemContrato(a) ? "ocupada"
    : estaVaga(a) ? "vaga" : a.property.status === "outro" ? "uso_proprio" : "terreno";
  if (atrasos.has(a.property.id)) return "em_atraso";
  const parada = snap.fontes.some((f) => f.parada && f.landlord.id === snap.fonteDoContrato[c.id]);
  return parada || a.arrears?.stale === true ? "sem_informacao" : "em_dia";
}
