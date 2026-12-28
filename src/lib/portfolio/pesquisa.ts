// PESQUISA GLOBAL (V4, REDESENHO.md §3.2). Módulo PURO: o índice e a procura.
//
// Procura-se o que a família sabe dizer: "camélias", "marta", "1.º esq", um NIF, um
// artigo. Sem acentos, sem maiúsculas, todas as palavras têm de aparecer (em qualquer
// ordem). O índice monta-se no servidor sobre o snapshot e filtra-se no browser; nada vai
// à BD por cada tecla. Os números (dívida, estado) vêm de Rendas e Imóveis, nunca daqui.

import { toMonthKey } from "../arrears";
import { escopoSeguro, TIPO_DOCUMENTO_LABEL, tipoDoDocumento } from "../documentos";
import { addMonthsKey, monthLabel } from "../format";
import { isRustico } from "../irs";
import { ESTADO_MES_LABEL } from "../monthcell";
import { estaVaga, ocupadaSemContrato, resumirPredios, type ResumoPredio } from "./imoveis";
import { chaveDoInquilino, devedores, rotaDoInquilino, type ContratoEmAtraso } from "./inquilinos";
import { nomeCurtoDaPessoa, nomeCurtoDoPredio } from "./nomes";
import { nomeDaFracao } from "./predios";
import { linhasDeRendas, type LinhaDeRenda } from "./rendas";
import type { Ativo, Snapshot } from "./snapshot";

export type TipoResultado = "predio" | "fracao" | "inquilino" | "documento";

export interface EstadoResultado {
  texto: string;
  tom: "perda" | "tinta" | "neutro";
  /** Só em dívida. */
  valor?: number;
  /** Os meses em dívida. */
  detalhe?: string;
}

export interface ItemPesquisa {
  /** Único dentro do tipo (vários resultados podem abrir a mesma página). */
  id: string;
  tipo: TipoResultado;
  titulo: string;
  sub: string;
  href: string;
  /** Texto normalizado onde se procura. */
  chave: string;
  estado?: EstadoResultado;
}

export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[º°.]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

type Casa = Ativo & { rotulo: string };

/** O que se sabe de cada inquilino, uma vez só para o índice todo. */
function inquilinosDaCarteira(snap: Snapshot) {
  const ativos = new Map<string, Ativo[]>();
  for (const a of snap.ativos) {
    if (!a.activeContract) continue;
    const chave = chaveDoInquilino(a.activeContract);
    ativos.set(chave, [...(ativos.get(chave) ?? []), a]);
  }
  for (const lista of ativos.values()) {
    lista.sort((x, y) => (y.activeContract!.start_date ?? "").localeCompare(x.activeContract!.start_date ?? ""));
  }
  return {
    ativos,
    linhas: new Map(linhasDeRendas(snap).map((l) => [l.chave, l])),
    dividas: new Map(devedores(snap).flatMap((d) => d.contratos.map((c) => [c.contract.id, c] as const))),
  };
}
type Inquilinos = ReturnType<typeof inquilinosDaCarteira>;

function emAtraso(valor: number, meses: string[]): EstadoResultado {
  const detalhe = meses.length > 3 ? `${meses.length} meses` : meses.map((m) => monthLabel(m, false)).join(", ");
  return { texto: ESTADO_MES_LABEL.atraso, tom: "perda", valor, detalhe };
}

function estadoDaLinha(l: LinhaDeRenda | undefined): EstadoResultado | undefined {
  if (!l) return undefined;
  if (l.estado === "em_atraso") return emAtraso(l.valorEmAtraso, l.mesesEmFalta);
  if (l.estado === "paga") return { texto: ESTADO_MES_LABEL.pago, tom: "tinta" };
  const texto = l.estado === "por_receber" ? ESTADO_MES_LABEL.por_receber : ESTADO_MES_LABEL.sem_info;
  return { texto, tom: "neutro" };
}

function dividaDoContrato(c: ContratoEmAtraso): EstadoResultado {
  return emAtraso(c.divida, Array.from({ length: c.meses }, (_, i) => addMonthsKey(c.desde, i)));
}

/** O mês corrente só desta casa, pela tira de Rendas. Só se chama sem dívida nela. */
function esteMes(a: Ativo, snap: Snapshot): EstadoResultado | undefined {
  const mes = linhasDeRendas({ ...snap, correntes: [a] })[0]?.tira.find((m) => m.chave === toMonthKey(snap.hoje));
  if (!mes) return undefined;
  if (mes.estado === "pago") return { texto: ESTADO_MES_LABEL.pago, tom: "tinta" };
  return { texto: mes.estado === "por_receber" ? ESTADO_MES_LABEL.por_receber : ESTADO_MES_LABEL.sem_info, tom: "neutro" };
}

/** O estado do contrato DESTA fração. Com várias frações, o do inquilino não serve. */
function estadoDaCasa(a: Ativo, snap: Snapshot, inq: Inquilinos): EstadoResultado | undefined {
  const c = a.activeContract;
  if (c) {
    const chave = chaveDoInquilino(c);
    if (inq.ativos.get(chave)!.length === 1) return estadoDaLinha(inq.linhas.get(chave));
    const divida = inq.dividas.get(c.id);
    return divida ? dividaDoContrato(divida) : esteMes(a, snap);
  }
  const texto = estaVaga(a) ? "Vaga"
    : ocupadaSemContrato(a) ? ESTADO_MES_LABEL.fora
    : a.property.status === "vendido" ? "Vendido"
    : a.property.status === "outro" && !isRustico(a.property.matriz_article) ? "Uso próprio"
    : isRustico(a.property.matriz_article) ? "Terreno" : null;
  return texto ? { texto, tom: "neutro" } : undefined;
}

/** Tudo o que se pode escrever para chegar a uma casa. */
function nomesDaCasa(a: Ativo, curto: string): string {
  const p = a.property;
  return `${curto} ${nomeDaFracao(p)} ${p.name} ${p.matriz_article ?? ""} ${p.address ?? ""}`;
}

function itemDaCasa(f: Casa, snap: Snapshot, inq: Inquilinos): ItemPesquisa {
  const c = f.activeContract;
  const curto = snap.nomesCurtos[f.property.id];
  return {
    id: f.property.id,
    tipo: "fracao",
    titulo: curto,
    sub: c ? nomeCurtoDaPessoa(c.tenant_name) : "",
    href: c ? rotaDoInquilino(chaveDoInquilino(c)) : `/fracoes/${f.property.id}`,
    chave: normalizar(`${nomesDaCasa(f, curto)} ${f.rotulo}`),
    estado: estadoDaCasa(f, snap, inq),
  };
}

function itemDoPredio(p: ResumoPredio): ItemPesquisa {
  const titulo = nomeCurtoDoPredio(p.nome);
  const estado: EstadoResultado | undefined = p.fracoesEmAtraso > 0
    ? { texto: `${p.fracoesEmAtraso} em atraso`, tom: "perda" }
    : p.vagas > 0 ? { texto: `${p.vagas} ${p.vagas === 1 ? "vaga" : "vagas"}`, tom: "neutro" } : undefined;
  return {
    id: p.chave,
    tipo: "predio",
    titulo,
    sub: `${p.fracoes.length} frações`,
    href: `/imoveis/${encodeURIComponent(p.chave)}`,
    chave: normalizar(`${titulo} ${p.nome} ${p.morada ?? ""} ${p.chave}`),
    estado,
  };
}

/** Um resultado por inquilino, tenha as frações que tiver. */
function itemDoInquilino(chave: string, ativos: Ativo[], snap: Snapshot, inq: Inquilinos): ItemPesquisa {
  const { tenant_name, tenant_nif } = ativos[0].activeContract!;
  const titulo = nomeCurtoDaPessoa(tenant_name);
  const onde = ativos.length === 1 ? snap.nomesCurtos[ativos[0].property.id] : `${ativos.length} frações`;
  const nomes = ativos.map((a) => a.activeContract!.tenant_name).join(" ");
  const href = rotaDoInquilino(chave);
  return {
    id: href,
    tipo: "inquilino",
    titulo,
    sub: `${onde}${tenant_nif ? ` · NIF ${tenant_nif}` : ""}`,
    href,
    chave: normalizar(`${titulo} ${nomes} ${tenant_nif ?? ""}`),
    estado: estadoDaLinha(inq.linhas.get(chave)),
  };
}

/** Pessoas, casas e prédios. Os documentos vão à parte (`indiceDeDocumentos`). */
export function construirIndice(snap: Snapshot): ItemPesquisa[] {
  const inq = inquilinosDaCarteira(snap);
  const casas = resumirPredios(snap).flatMap((p) => [
    ...(p.fracoes.length > 1 ? [itemDoPredio(p)] : []),
    ...p.fracoes.map((f) => itemDaCasa(f, snap, inq)),
  ]);
  return [...casas, ...[...inq.ativos].map(([chave, ativos]) => itemDoInquilino(chave, ativos, snap, inq))];
}

// Na junção passa a `tituloDoDocumento` de lib/documentos.
function tituloDoResultado(nome: string): string {
  const tipo = tipoDoDocumento(nome);
  return tipo === "outro" ? nome.replace(/\.[a-z0-9]+$/i, "").replace(/_+/g, " ") : TIPO_DOCUMENTO_LABEL[tipo];
}

export function indiceDeDocumentos(
  snap: Pick<Snapshot, "ativos" | "nomesCurtos">,
  docs: Array<{ path: string; escopo: string; nome: string }>,
): ItemPesquisa[] {
  const casas = new Map(snap.ativos.flatMap((a) =>
    a.property.matriz_article ? [[escopoSeguro(a.property.matriz_article), a] as const] : []));
  return docs.map((d) => {
    const casa = casas.get(d.escopo);
    const onde = casa ? snap.nomesCurtos[casa.property.id] : d.escopo === "geral" ? "Geral" : `Artigo ${d.escopo}`;
    const titulo = tituloDoResultado(d.nome);
    return {
      id: d.path,
      tipo: "documento",
      titulo,
      sub: onde,
      href: casa ? `/arquivo?fracao=${casa.property.id}` : "/arquivo",
      // Também o nome como é: `normalizar` tira o "." e colava a extensão à última palavra.
      chave: normalizar(`${titulo} ${d.nome} ${d.nome.replace(/[_.]/g, " ")} ${casa ? nomesDaCasa(casa, onde) : onde}`),
    };
  });
}

const ORDEM_TIPO: Record<TipoResultado, number> = { predio: 0, fracao: 1, inquilino: 2, documento: 3 };

// A mesma divisão na chave e na pergunta: artigo, morada e ficheiro escrevem-se como são.
const SEPARADORES = /[\s,·/_-]+/;

export function procurar(indice: ItemPesquisa[], q: string, max = 12): ItemPesquisa[] {
  const termos = normalizar(q).split(SEPARADORES).filter(Boolean);
  if (termos.length === 0) return [];
  return indice
    // Cada termo no INÍCIO de uma palavra, e um número curto (andar, porta) só a palavra
    // INTEIRA: "esculca 2" é o 2.º andar, e com `includes` o "2" casava com os dígitos do
    // artigo matricial (182341-…) de todas as frações do prédio. NIF e artigo, com 3+
    // dígitos, continuam a casar pelo início.
    .filter((i) => {
      const palavras = i.chave.split(SEPARADORES);
      return termos.every((t) => {
        const exato = /^\d{1,2}$/.test(t);
        return palavras.some((w) => (exato ? w === t : w.startsWith(t)));
      });
    })
    .map((i) => ({ i, nota: normalizar(i.titulo).startsWith(termos[0]) ? 0 : 1 }))
    .sort((a, b) => a.nota - b.nota || ORDEM_TIPO[a.i.tipo] - ORDEM_TIPO[b.i.tipo] || a.i.titulo.localeCompare(b.i.titulo, "pt"))
    .slice(0, max)
    .map((x) => x.i);
}
