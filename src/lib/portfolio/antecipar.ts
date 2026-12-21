// A VIGIAR (21/12/2026). Módulo PURO: o que aí vem, antes de ser problema.
// As cartas de cobrança ficam de fora: já estão em "A fazer".

import { ANTECEDENCIA_DA_CARTA_DIAS, limiteDaCarta, upcomingContractEnds } from "../calc";
import { addMonthsKey, fmtPct, mesPorExtenso, nomeProprio } from "../format";
import { podeSubir, vaiPoderSubir } from "./baratas";
import { dependencia, LIMITE_DE_DEPENDENCIA } from "./dependencia";
import { casasVazias } from "./imoveis";
import { chaveDoInquilino, devedores, rotaDoInquilino } from "./inquilinos";
import { nomeDaFracao } from "./predios";
import type { Ativo, Snapshot } from "./snapshot";

export interface Sinal {
  id: string;
  titulo: string;
  sub: string;
  valor?: number;
  unidade?: string;
  href: string;
}

const DIAS_DE_FIM = 120;
const MAX_NOMES = 3;

function nomes(lista: string[]): string {
  const resto = lista.length - MAX_NOMES;
  const primeiros = lista.slice(0, MAX_NOMES).join(", ");
  return resto > 0 ? `${primeiros} e mais ${resto}` : primeiros;
}

const diaEMes = (iso: string) => `${Number(iso.slice(8, 10))} de ${mesPorExtenso(iso)}`;
const soma = (valores: number[]) => valores.reduce((s, v) => s + v, 0);

/** Aos 3 meses de mora a lei deixa terminar o contrato: avisa quem vai em 2.
 *  Vários juntam-se numa linha, para não taparem os outros sinais. */
function quaseTresMeses(snap: Snapshot): Sinal[] {
  const quase = devedores(snap).filter((d) => Math.max(...d.contratos.map((c) => c.meses)) === 2);
  if (quase.length === 0) return [];
  // O 3.º mês em falta só vence no mês a seguir a ele (dia 8).
  const desde = quase.flatMap((d) => d.contratos.filter((c) => c.meses === 2).map((c) => c.desde)).sort()[0];
  const quando = `aos 3 meses em falta em ${mesPorExtenso(addMonthsKey(desde, 3))}`;
  const um = quase.length === 1;
  return [{
    id: "tres-meses", href: um ? rotaDoInquilino(quase[0].chave) : "/rendas#em-atraso",
    titulo: um ? `${nomeProprio(quase[0].nome)} chega ${quando}` : `${quase.length} inquilinos chegam ${quando}`,
    sub: um ? "Aos 3 meses a lei deixa terminar o contrato." : nomes(quase.map((d) => nomeProprio(d.nome))),
  }];
}

function linhaDeSubida(id: string, ativos: Ativo[], quando: string, envio: string): Sinal[] {
  if (ativos.length === 0) return [];
  const n = ativos.length;
  return [{
    id, href: "/financas?tab=baratas",
    titulo: `${n} ${n === 1 ? "renda pode" : "rendas podem"} subir ${quando}`,
    sub: `A carta tem de chegar ${ANTECEDENCIA_DA_CARTA_DIAS} dias antes: ${envio}`,
    valor: soma(ativos.map((a) => (a.rendaAtualizavel!.suggestedRent! - a.activeContract!.rent) * 12)),
    unidade: "por ano",
  }];
}

function subidas(snap: Snapshot): Sinal[] {
  const futuras = snap.correntes.filter(vaiPoderSubir);
  const primeira = (campo: "eligibleSince" | "effectiveFrom") =>
    futuras.map((a) => a.rendaAtualizavel![campo]!).sort()[0];
  const prazo = futuras.length > 0 ? limiteDaCarta(primeira("eligibleSince")) : "";
  return [
    ...linhaDeSubida("subir-ja", snap.correntes.filter(podeSubir), "já", "envia já"),
    ...(futuras.length > 0 ? linhaDeSubida("subir-breve", futuras,
      `a partir de ${mesPorExtenso(primeira("effectiveFrom"))}`,
      prazo <= snap.hoje ? "envia já" : `envia até ${diaEMes(prazo)}`) : []),
  ];
}

/** As mesmas casas do ecrã Imóveis, sem as que o Portal dá como arrendadas. */
function vazias(snap: Snapshot): Sinal[] {
  const vazias = casasVazias(snap.ativos).casas.filter((c) => !c.semContratoRegistado);
  if (vazias.length === 0) return [];
  const valor = soma(vazias.map((c) => c.podiaRender ?? 0));
  return [{
    id: "vazias", href: "/imoveis",
    titulo: `${vazias.length} ${vazias.length === 1 ? "casa vazia" : "casas vazias"}`,
    sub: nomes(vazias.map((c) => nomeDaFracao(c.ativo.property))),
    ...(valor > 0 ? { valor, unidade: "por mês, estimado" } : {}),
  }];
}

function fimDeContratos(snap: Snapshot): Sinal[] {
  const contratos = upcomingContractEnds(
    snap.correntes.flatMap((a) => (a.activeContract ? [a.activeContract] : [])), snap.hoje, DIAS_DE_FIM);
  if (contratos.length === 0) return [];
  const [c] = contratos, um = contratos.length === 1;
  return [{
    id: "fim-de-contrato",
    href: um ? rotaDoInquilino(chaveDoInquilino(c)) : "/contratos",
    titulo: um ? `Um contrato termina a ${diaEMes(c.end_date!)}`
      : `${contratos.length} contratos terminam nos próximos 4 meses`,
    sub: nomes(contratos.map((x) => nomeProprio(x.tenant_name))),
  }];
}

function dependencias(snap: Snapshot): Sinal[] {
  const d = dependencia(snap);
  return ([["predio", "prédio"], ["inquilino", "inquilino"]] as const).flatMap(([eixo, rotulo]) => {
    const maior = d[eixo][0];
    if (!maior || maior.quota <= LIMITE_DE_DEPENDENCIA[eixo]) return [];
    return [{
      id: `dependencia-${eixo}`, href: "/financas?tab=concentracao",
      titulo: `${fmtPct(maior.quota)} da renda vem de um só ${rotulo}`, sub: maior.nome,
    }];
  });
}

/** Todos os sinais, do mais urgente para o menos. */
export function sinais(snap: Snapshot): Sinal[] {
  return [quaseTresMeses, subidas, fimDeContratos, vazias, dependencias].flatMap((f) => f(snap));
}
