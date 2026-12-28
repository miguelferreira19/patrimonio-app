// A VIGIAR (21/12/2026). Módulo PURO: o que aí vem, antes de ser problema.
// As cartas de cobrança e de subida de renda ficam de fora: já estão em "A fazer", com o "feito".

import { upcomingContractEnds } from "../calc";
import { addMonthsKey, fmtPct, mesPorExtenso } from "../format";
import { dependencia, LIMITE_DE_DEPENDENCIA } from "./dependencia";
import { casasVazias } from "./imoveis";
import { chaveDoInquilino, devedores, rotaDoInquilino } from "./inquilinos";
import { nomeCurtoDaPessoa } from "./nomes";
import type { Snapshot } from "./snapshot";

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
    titulo: um ? `${nomeCurtoDaPessoa(quase[0].nome)} chega ${quando}` : `${quase.length} inquilinos chegam ${quando}`,
    sub: um ? "Aos 3 meses a lei deixa terminar o contrato." : nomes(quase.map((d) => nomeCurtoDaPessoa(d.nome))),
  }];
}

/** As mesmas casas do ecrã Imóveis, sem as que o Portal dá como arrendadas. */
function vazias(snap: Snapshot): Sinal[] {
  const vazias = casasVazias(snap.ativos).casas;
  if (vazias.length === 0) return [];
  const valor = soma(vazias.map((c) => c.podiaRender ?? 0));
  return [{
    id: "vazias", href: "/imoveis",
    titulo: `${vazias.length} ${vazias.length === 1 ? "casa vazia" : "casas vazias"}`,
    sub: nomes(vazias.map((c) => snap.nomesCurtos[c.ativo.property.id])),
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
    sub: nomes(contratos.map((x) => nomeCurtoDaPessoa(x.tenant_name))),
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
  return [quaseTresMeses, fimDeContratos, vazias, dependencias].flatMap((f) => f(snap));
}
