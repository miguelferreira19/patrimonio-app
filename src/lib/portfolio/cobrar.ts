// AS CARTAS DE COBRANÇA por enviar. Módulo PURO: UMA linha por devedor (n.º 33), com o mesmo
// estado "feito" do Calendário (n.º 4 e n.º 32). Serve o Início, as Tarefas e as Cartas.

import { cartaSugerida, type CartaSugerida } from "./carta-sugerida";
import { chaveDaCartaDeCobranca, feitosDaCarteira } from "./feito";
import { devedores } from "./inquilinos";
import type { Snapshot } from "./snapshot";

export interface CartaDeCobranca {
  contratoId: string;
  tipo: CartaSugerida;
  meses: number;
  divida: number;
  /** Primeiro mês em falta. */
  desde: string;
  propertyId?: string;
  /** A carta que está marcada (pode ser a resolução); sem marca, a sugerida. */
  tipoFeito?: CartaSugerida | "resolucao";
  /** A chave marcada, para "Desfazer"; sem marca, a da sugerida. */
  chaveFeito: string;
  /** Dia em que a carta foi gerada ou marcada, ou null. */
  feitaEm: string | null;
}

export interface DevedorACobrar {
  chave: string;
  nome: string;
  tipo: CartaSugerida;
  meses: number;
  divida: number;
  /** Uma por contrato em atraso: quase sempre uma só. */
  cartas: CartaDeCobranca[];
  /** Todas as cartas já foram geradas: sai do "A fazer". */
  feito: boolean;
}

export function cobrancas(snap: Snapshot): DevedorACobrar[] {
  const feitos = feitosDaCarteira(snap.insightState);
  return devedores(snap).map((d) => {
    const cartas = d.contratos.map((c): CartaDeCobranca => {
      const tipo = cartaSugerida(c.meses);
      // Com 3 ou mais meses, quem já gerou a resolução não tem a interpelação por fazer.
      const servem = tipo === "interpelacao" ? [tipo, "resolucao" as const] : [tipo];
      const tipoFeito = servem.find((t) => feitos.has(chaveDaCartaDeCobranca(t, c))) ?? tipo;
      const chaveFeito = chaveDaCartaDeCobranca(tipoFeito, c);
      return { contratoId: c.contract.id, propertyId: c.property.id, tipo, tipoFeito, meses: c.meses,
        divida: c.divida, desde: c.desde, chaveFeito, feitaEm: feitos.get(chaveFeito) ?? null };
    });
    const meses = Math.max(...cartas.map((c) => c.meses));
    return { chave: d.chave, nome: d.nome, tipo: cartaSugerida(meses), meses,
      divida: cartas.reduce((s, c) => s + c.divida, 0), cartas, feito: cartas.every((c) => c.feitaEm !== null) };
  });
}
