import type { ResumoPredio } from "@/lib/portfolio/imoveis";
import { devedores } from "@/lib/portfolio/inquilinos";
import type { Ativo, Snapshot } from "@/lib/portfolio/snapshot";
import { addMonthsKey } from "@/lib/format";

export type Selo = { texto: string; tom: "perda" | "futuro" | "neutro" | "confirmado" };

/** Os selos de um prédio: "2 em atraso", "sem recibos", "1 vaga" ou "em dia". */
export function selosDoPredio(p: ResumoPredio): Selo[] {
  const selos: Selo[] = [];
  if (p.fracoesEmAtraso > 0) selos.push({ texto: `${p.fracoesEmAtraso} em atraso`, tom: "perda" });
  if (p.recibosParados) selos.push({ texto: "sem recibos", tom: "futuro" });
  if (p.vagas > 0) selos.push({ texto: `${p.vagas} ${p.vagas === 1 ? "vaga" : "vagas"}`, tom: "neutro" });
  if (selos.length === 0) selos.push({ texto: p.correntes === 0 ? "sem frações arrendáveis" : "em dia", tom: "confirmado" });
  return selos;
}

export type EstadoDaFracao = "em_atraso" | "em_dia" | "sem_informacao" | "vaga" | "terreno" | "vendida";
export const ESTADO_DA_FRACAO: Record<EstadoDaFracao, string> = {
  em_atraso: "Em atraso", em_dia: "Em dia", sem_informacao: "Sem informação",
  vaga: "Vaga", terreno: "Terreno", vendida: "Vendida",
};

/** Os meses em atraso de cada contrato ativo ("YYYY-MM-01"), da mesma lista que o Início. */
export function mesesEmFaltaPorContrato(snap: Snapshot): Map<string, string[]> {
  return new Map(devedores(snap).flatMap((d) => d.contratos.map((c) => [
    c.contract.id, Array.from({ length: c.meses }, (_, i) => addMonthsKey(c.desde, i)),
  ] as const)));
}

export function estadoDaFracao(a: Ativo, snap: Snapshot, emFalta: Map<string, string[]>): EstadoDaFracao {
  const c = a.activeContract;
  if (!c) return a.property.status === "terreno" ? "terreno" : a.property.status === "vendido" ? "vendida" : "vaga";
  if (emFalta.has(c.id)) return "em_atraso";
  const parada = snap.fontes.some((f) => f.parada && f.landlord.id === snap.fonteDoContrato[c.id]);
  return parada || a.arrears?.stale === true ? "sem_informacao" : "em_dia";
}
