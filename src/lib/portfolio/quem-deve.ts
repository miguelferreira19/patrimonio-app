// "QUEM DEVE" por prédio (reestruturação de 12/12/2026). Módulo PURO: só reagrupa o que já
// existe. A dívida vem SEMPRE de `devedores()`, que parte de `emAtrasoDaCarteira`, por isso
// o total é o mesmo em todos os ecrãs.

import { addMonthsKey } from "../format";
import { chaveDoInquilino, devedores } from "./inquilinos";
import { resumirPredios } from "./imoveis";
import { fontesParadas, fonteParadaDoContrato } from "./insights";
import { resumoDoSnapshot } from "./mes";
import { nomeCurtoDaPessoa } from "./nomes";
import { chaveDoPredio, rotuloDaFracao } from "./predios";
import type { Snapshot } from "./snapshot";

export interface DividaDeFracao {
  /** Chave do inquilino (leva à ficha). */
  chave: string;
  nome: string;
  /** A fração dentro do prédio ("1.º Esq."). */
  fracao: string;
  /** Nome curto e único da casa (`snap.nomesCurtos`). */
  casa: string;
  /** Meses em falta ("YYYY-MM-01"), por ordem. */
  meses: string[];
  valor: number;
  /** A fonte dos recibos parou: a dívida conta só até aí, e o último mês pode ser um recibo
   *  por emitir. Primeiro mês sem recibos, ou null. */
  semRecibosDesde: string | null;
}

export interface PredioEmDivida {
  chave: string;
  nome: string;
  valor: number;
  linhas: DividaDeFracao[];
}

export interface FonteSemRecibos {
  id: string;
  nome: string;
  /** Primeiro mês sem recibos. */
  desde: string;
  fracoes: number;
}

/** Um contrato que ainda não pagou o mês corrente. Não é dívida. */
export interface FaltaPagar {
  contratoId: string;
  chave: string;
  nome: string;
  casa: string;
  valor: number;
}

export interface QuemDeve {
  total: number;
  inquilinos: number;
  predios: PredioEmDivida[];
  /** Prédios arrendados sem dívida. */
  emDia: number;
  /** Este mês, só contratos com fonte viva. */
  pagos: number;
  contratos: number;
  /** Os que faltam: `contratos - pagos` linhas. */
  faltam: FaltaPagar[];
  semRecibos: FonteSemRecibos[];
}

export function quemDeve(snap: Snapshot): QuemDeve {
  const resumos = resumirPredios(snap);
  const nomes = new Map(resumos.map((p) => [p.chave, p.nome]));
  const porPredio = new Map<string, PredioEmDivida>();
  const lista = devedores(snap);
  for (const d of lista) {
    for (const c of d.contratos) {
      const chave = chaveDoPredio(c.property.matriz_article, c.property.id).chave;
      const predio = porPredio.get(chave) ?? { chave, nome: nomes.get(chave) ?? rotuloDaFracao(c.property), valor: 0, linhas: [] };
      predio.valor += c.divida;
      predio.linhas.push({
        chave: d.chave, nome: nomeCurtoDaPessoa(c.contract.tenant_name), fracao: rotuloDaFracao(c.property),
        casa: snap.nomesCurtos[c.property.id], valor: c.divida,
        meses: Array.from({ length: c.meses }, (_, i) => addMonthsKey(c.desde, i)),
        semRecibosDesde: fonteParadaDoContrato(snap, c.contract.id)?.desde ?? null,
      });
      porPredio.set(chave, predio);
    }
  }
  const predios = [...porPredio.values()].map((p) => ({ ...p, linhas: p.linhas.sort((a, b) => b.valor - a.valor) }))
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, "pt"));
  const mes = resumoDoSnapshot(snap);
  const porContrato = new Map(snap.correntes.flatMap((a) => a.activeContract ? [[a.activeContract.id, a] as const] : []));
  return {
    total: lista.reduce((soma, d) => soma + d.divida, 0),
    inquilinos: lista.length,
    predios,
    emDia: resumos.filter((p) => p.estado === "em_dia" || p.estado === "vaga").length,
    pagos: mes.pagos,
    contratos: mes.total,
    faltam: mes.porReceberContratos.map(({ id, valor }) => {
      const { property, activeContract: c } = porContrato.get(id)!;
      return { contratoId: id, chave: chaveDoInquilino(c!), nome: nomeCurtoDaPessoa(c!.tenant_name), casa: snap.nomesCurtos[property.id], valor };
    }),
    semRecibos: fontesParadas(snap).map((f) => ({
      id: f.landlord.id,
      nome: f.nome,
      desde: f.desde,
      fracoes: f.contratos,
    })),
  };
}
