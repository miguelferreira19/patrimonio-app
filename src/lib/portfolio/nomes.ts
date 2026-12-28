// NOMES CURTOS (n.º 46). Módulo PURO: só para listas e telemóvel.
//
// NUNCA em cartas, recibos ou impostos: aí usa-se `nomeDaFracao` e `nomeProprio`, por inteiro.
// Um nome curto só é único dentro da carteira toda, por isso calcula-se para todas as frações
// de uma vez: ler `snap.nomesCurtos[property.id]`.

import { nomeProprio } from "../format";
import { agruparPredios, nomeDaFracao, normalizarMorada, type FracaoBase } from "./predios";

const TIPO_DE_VIA = /^(?:rua|r\.|avenida|av\.?|travessa|largo|praça|praceta)\s+(?:(?:da|do|das|dos|de)\s+)?/i;

/** "Rua das Flores, 68" -> "Flores 68". */
export function nomeCurtoDoPredio(nome: string): string {
  const curto = nome.replace(TIPO_DE_VIA, "").replace(/,\s*/g, " ").trim();
  return curto ? curto.charAt(0).toUpperCase() + curto.slice(1) : nome;
}

/** "Casa" ou "Garagem" sozinhos não dizem qual: junta-se a rua. */
const GENERICO = /^(?:casa|garagem|loja|armazém|arrumo|arrecadação|apartamento|fração)$/i;

/** Id da fração -> nome curto, sem repetições: o curto, depois o completo, depois numerado. */
export function nomesCurtosDasFracoes(fracoes: FracaoBase[]): Record<string, string> {
  const opcoes = agruparPredios(fracoes).flatMap((p) => p.fracoes.map((f) => {
    const predio = nomeCurtoDoPredio(p.nome), completo = nomeDaFracao(f.property);
    const rua = GENERICO.test(predio) ? normalizarMorada(f.property.address) : null;
    const curto = rua ? `${predio}, ${nomeCurtoDoPredio(rua)}` : p.tipo === "terrenos" ? f.rotulo : p.fracoes.length === 1 ? predio : `${predio} · ${f.rotulo}`;
    return { id: f.property.id, nomes: [curto, completo] };
  }));
  const nivel = new Map(opcoes.map((o) => [o.id, 0]));
  const atual = (o: (typeof opcoes)[number]) => o.nomes[nivel.get(o.id)!];
  const contar = () => opcoes.reduce((m, o) => m.set(atual(o), (m.get(atual(o)) ?? 0) + 1), new Map<string, number>());
  const repetidos = contar();
  for (const o of opcoes) if (repetidos.get(o.nomes[0])! > 1) nivel.set(o.id, 1);
  const vistos = new Map<string, number>(), aindaRepetidos = contar();
  return Object.fromEntries(opcoes.map((o) => {
    const nome = atual(o);
    if (aindaRepetidos.get(nome) === 1) return [o.id, nome];
    vistos.set(nome, (vistos.get(nome) ?? 0) + 1);
    return [o.id, `${nome} (${vistos.get(nome)})`];
  }));
}

const EMPRESA = /\b(?:lda|s\.?\s?a|unipessoal|sociedade|associação|banco|companhia)\b\.?/i;

/** Primeiro e último nome. Empresas e nomes com "e" (casais, "Costa e Silva") ficam inteiros. */
export function nomeCurtoDaPessoa(nome: string | null | undefined): string {
  const inteiro = nomeProprio(nome), partes = inteiro.split(/\s+/);
  if (partes.length <= 2 || EMPRESA.test(inteiro) || partes.some((p) => p === "e" || p === "&") || /\d/.test(inteiro)) return inteiro;
  return `${partes[0]} ${partes.at(-1)}`;
}
