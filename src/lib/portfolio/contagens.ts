// AS CONTAGENS que vários ecrãs mostram. Módulo PURO. Uma pergunta, um número: quem precisar
// de uma parte diz que parte é.

import { classifyUso, reducedRateEligibility } from "../irs";
import type { Contract } from "../types";
import { fonteParadaDoContrato } from "./insights";
import { devedores } from "./inquilinos";
import { linhasDeRendas } from "./rendas";
import type { Snapshot } from "./snapshot";

/** Falta saber o prazo. "Sem termo" é um prazo conhecido: não falta nada. */
export function semPrazoRegistado(c: Pick<Contract, "term_kind" | "expected_end_date">): boolean {
  return c.term_kind !== "sem_termo" && !(c.term_kind === "prazo_certo" && c.expected_end_date);
}

/** Contratos ativos sem prazo. `habitacao`: os que interessam ao IRS. `longos`: desses, os que já
 *  levam 5 ou mais anos e podem ter taxa reduzida, que são os que vale a pena confirmar. */
export function contratosSemPrazo(snap: Pick<Snapshot, "correntes" | "hoje">): { total: number; habitacao: number; longos: number } {
  const sem = snap.correntes.filter((a) => a.activeContract && semPrazoRegistado(a.activeContract));
  return { total: sem.length, habitacao: sem.filter((a) => classifyUso(a.property.typology) === "habitacao").length,
    longos: sem.filter((a) =>
    reducedRateEligibility(a.activeContract!, a.property.typology, 100, snap.hoje).prazoDesconhecido).length };
}

/** Inquilinos sem informação. `devedores` são os que também têm a fonte parada, mas já deviam
 *  antes de ela parar: aparecem em "Em atraso", e é por isso que os dois números diferem. */
export function inquilinosSemInformacao(snap: Snapshot): { inquilinos: number; devedores: number } {
  return {
    inquilinos: linhasDeRendas(snap).filter((l) => l.estado === "sem_informacao").length,
    devedores: devedores(snap).filter((d) => d.contratos.some((c) => fonteParadaDoContrato(snap, c.contract.id))).length,
  };
}
