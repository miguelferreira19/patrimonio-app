import { notFound } from "next/navigation";
import { lerArquivo } from "@/components/documentos/lista";
import { getSession } from "@/lib/data";
import { escopoSeguro } from "@/lib/documentos";
import { lastMonthsKeys, nomeProprio } from "@/lib/format";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { cobrancas } from "@/lib/portfolio/cobrar";
import { resumirPredios } from "@/lib/portfolio/imoveis";
import { chaveDoInquilino, chaveDoUrl, devedores, fichaDoInquilino, type FichaInquilino } from "@/lib/portfolio/inquilinos";
import { chaveDoPredio, nomeDaFracao } from "@/lib/portfolio/predios";
import { linhasDeRendas, type LinhaDeRenda } from "@/lib/portfolio/rendas";
import type { Snapshot } from "@/lib/portfolio/snapshot";
import { createClient } from "@/lib/supabase/server";
import type { LinhaDoArquivo } from "./abrir-contrato";
import { contratoNoArquivo, diaHabitual, recebidoNaTira } from "./dados";

/** Uma falha a ler o arquivo não deita a ficha abaixo: fica "Arquivo indisponível". */
async function lerDocs() {
  try {
    const { erro, docs } = await lerArquivo(await createClient());
    return erro ? null : docs;
  } catch {
    return null;
  }
}

function contratosNoArquivo(snap: Snapshot, ficha: FichaInquilino, docs: Awaited<ReturnType<typeof lerDocs>>): LinhaDoArquivo[] {
  const ativos = ficha.contratos.filter((c) => c.contract.status === "ativo");
  return ativos.map(({ contract, property }) => {
    const escopo = escopoSeguro(property.matriz_article);
    const daFracao = snap.ativos.filter((a) => a.property.id === property.id
      || (property.matriz_article && escopoSeguro(a.property.matriz_article) === escopo)).flatMap((a) => a.contracts);
    return { id: contract.id, fracaoId: property.id, fracao: ativos.length > 1 ? nomeDaFracao(property) : null,
      resultado: contratoNoArquivo(docs, contract, property, daFracao) };
  });
}

function linhaDaFicha(snap: Snapshot, chave: string, ficha: FichaInquilino): LinhaDeRenda {
  return linhasDeRendas(snap).find((l) => l.chave === chave) ?? {
    chave, nome: nomeProprio(ficha.nome), fracoes: [...new Set(ficha.contratos.map((c) => nomeDaFracao(c.property)))],
    estado: "sem_informacao", valorEmAtraso: 0, mesesEmAtraso: 0, desde: null, mesesEmFalta: [],
    ultimoMesPago: null, rendaMensal: ficha.rendaMensal,
    tira: lastMonthsKeys(12, `${snap.hoje.slice(0, 7)}-01`).map((chave) => ({ chave, estado: "fora" })),
  };
}

function predioDaFicha(snap: Snapshot, ficha: FichaInquilino) {
  const primeira = ficha.contratos.find((c) => c.contract.status === "ativo") ?? ficha.contratos[0];
  if (!primeira) return null;
  const { chave } = chaveDoPredio(primeira.property.matriz_article, primeira.property.id);
  const nome = resumirPredios(snap).find((p) => p.chave === chave)?.nome;
  return nome ? { chave, nome } : null;
}

/** `contrato` acha a ficha quando a chave do endereço já mudou (nome ou NIF corrigidos). */
export async function carregarFicha(segmento: string, contrato?: string) {
  const [{ isAdmin }, { snap, raw }, docs] = await Promise.all([getSession(), getSnapshotComRaw(), lerDocs()]);
  const doContrato = raw.contracts.find((c) => c.id === contrato);
  const pelaChave = chaveDoUrl(snap, segmento);
  const chave = pelaChave && fichaDoInquilino(snap, pelaChave) ? pelaChave : doContrato && chaveDoInquilino(doContrato);
  const ficha = chave ? fichaDoInquilino(snap, chave) : undefined;
  if (!ficha || !chave) notFound();
  const ids = ficha.contratos.map((c) => c.contract.id);
  const devedor = devedores(snap).find((d) => d.chave === chave);
  const linha = linhaDaFicha(snap, chave, ficha);
  const updates = raw.rentUpdates.filter((u) => ids.includes(u.contract_id));
  const atualizacao = updates.filter((u) => u.effective_date <= snap.hoje).map((u) => u.effective_date).sort().at(-1) ?? null;
  const datas = raw.payments.filter((p) => ids.includes(p.contract_id) && p.amount > 0).map((p) => p.received_date);
  const contratos = ficha.contratos.filter((c) => c.contract.status === "ativo").map(({ contract, property }) => ({
    contract, property, month: devedor?.contratos.find((c) => c.contract.id === contract.id)?.desde
      ?? `${snap.hoje.slice(0, 7)}-01`, expected: snap.expectedByContract[contract.id] ?? contract.rent,
  }));
  const ativos = snap.ativos.filter((a) => contratos.some((c) => c.contract.id === a.activeContract?.id));
  const cartas = cobrancas(snap).find((d) => d.chave === chave)?.cartas ?? [];
  return { snap, ficha, linha, cartas, devedor, atualizacao, updates, contratos, ativos, isAdmin,
    recebido: recebidoNaTira(snap.pagamentosRecentes, contratos.length ? contratos.map((c) => c.contract.id) : ids, linha.tira),
    arquivo: contratosNoArquivo(snap, ficha, docs),
    predio: predioDaFicha(snap, ficha), dia: diaHabitual(datas, snap.hoje) };
}
