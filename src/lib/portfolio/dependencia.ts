// DE QUEM E DE ONDE DEPENDE A RENDA (21/12/2026). Módulo PURO.
//
// Sobre a renda CONTRATADA hoje, e não sobre recibos: a herança não tem recibos desde agosto
// e, por recibos, os prédios dela pareciam valer metade. `concentracao()` (renda.ts) continua
// a medir o que foi recebido, para a projeção.

import { nomeProprio } from "../format";
import { chaveDoInquilino, rotaDoInquilino } from "./inquilinos";
import { agruparPredios, chaveDoPredio } from "./predios";
import type { Ativo, Snapshot } from "./snapshot";

export type Eixo = "predio" | "inquilino" | "concelho" | "titular";
export interface Parcela {
  chave: string;
  nome: string;
  renda: number;
  /** De 0 a 1. */
  quota: number;
  contratos: number;
  href: string | null;
}
export type Dependencia = Record<Eixo, Parcela[]> & { total: number };

/** Acima disto, perder uma só parcela sente-se: um quarto da renda num prédio, 10% num inquilino. */
export const LIMITE_DE_DEPENDENCIA: Record<"predio" | "inquilino", number> = { predio: 0.25, inquilino: 0.1 };

type Grupo = { nome: string; href: string | null; renda: number; contratos: number };

function parcelas(ativos: Ativo[], total: number, chaves: (a: Ativo) => Array<{ chave: string; nome: string; href?: string; parte: number }>): Parcela[] {
  const grupos = new Map<string, Grupo>();
  for (const a of ativos) for (const { chave, nome, href, parte } of chaves(a)) {
    const g = grupos.get(chave) ?? { nome, href: href ?? null, renda: 0, contratos: 0 };
    grupos.set(chave, { ...g, renda: g.renda + a.activeContract!.rent * parte, contratos: g.contratos + 1 });
  }
  return [...grupos].map(([chave, g]) => ({ chave, ...g, quota: total > 0 ? g.renda / total : 0 }))
    .sort((a, b) => b.renda - a.renda || a.nome.localeCompare(b.nome, "pt"));
}

export function dependencia(snap: Pick<Snapshot, "correntes">): Dependencia {
  const ativos = snap.correntes.filter((a) => a.activeContract && a.activeContract.rent > 0);
  const total = ativos.reduce((s, a) => s + a.activeContract!.rent, 0);
  const nomes = new Map(agruparPredios(snap.correntes).map((p) => [p.chave, p.nome]));
  return {
    total,
    predio: parcelas(ativos, total, (a) => {
      const { chave } = chaveDoPredio(a.property.matriz_article, a.property.id);
      return [{ chave, nome: nomes.get(chave) ?? a.property.name, href: `/imoveis/${encodeURIComponent(chave)}`, parte: 1 }];
    }),
    inquilino: parcelas(ativos, total, (a) => {
      const chave = chaveDoInquilino(a.activeContract!);
      return [{ chave, nome: nomeProprio(a.activeContract!.tenant_name), href: rotaDoInquilino(chave), parte: 1 }];
    }),
    concelho: parcelas(ativos, total, (a) => {
      const nome = a.property.municipality?.trim();
      return [{ chave: nome?.toLocaleLowerCase("pt-PT") ?? "?", nome: nome ? nomeProprio(nome) : "Concelho por registar", parte: 1 }];
    }),
    // Pelas quotas registadas; o que não chega a 100% fica à vista em vez de desaparecer.
    titular: parcelas(ativos, total, (a) => {
      const partes = a.titulares.map((t) => ({ chave: t.landlord.id, nome: nomeProprio(t.landlord.name), parte: Number(t.quota) / 100 }));
      const falta = 1 - partes.reduce((s, p) => s + p.parte, 0);
      return falta > 0.005 ? [...partes, { chave: "?", nome: "Quota por registar", parte: falta }] : partes;
    }),
  };
}
