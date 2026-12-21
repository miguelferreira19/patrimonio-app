import { notFound } from "next/navigation";
import { CabecalhoInquilino } from "@/components/inquilino/cabecalho";
import { CartasInquilino } from "@/components/inquilino/cartas";
import { diaHabitual } from "@/components/inquilino/dados";
import { FactosInquilino } from "@/components/inquilino/factos";
import { Linha, Money, Seccao, Tira } from "@/components/kit";
import { RegistarPagamento } from "@/components/registar-pagamento";
import { getSession } from "@/lib/data";
import { lastMonthsKeys } from "@/lib/format";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { chaveDoUrl, devedores, fichaDoInquilino } from "@/lib/portfolio/inquilinos";
import { chaveDoPredio, nomeDaFracao } from "@/lib/portfolio/predios";
import { resumirPredios } from "@/lib/portfolio/imoveis";
import { linhasDeRendas, type LinhaDeRenda } from "@/lib/portfolio/rendas";

export const dynamic = "force-dynamic";

async function carregarFicha(segmento: string) {
  const [{ isAdmin }, { snap, raw }] = await Promise.all([getSession(), getSnapshotComRaw()]);
  const chave = chaveDoUrl(snap, segmento);
  const ficha = chave ? fichaDoInquilino(snap, chave) : undefined;
  if (!ficha || !chave) notFound();
  const ids = ficha.contratos.map((c) => c.contract.id);
  const devedor = devedores(snap).find((d) => d.chave === chave);
  const linha: LinhaDeRenda = linhasDeRendas(snap).find((l) => l.chave === chave) ?? {
    chave, nome: ficha.nome, fracoes: [...new Set(ficha.contratos.map((c) => nomeDaFracao(c.property)))],
    estado: "sem_informacao", valorEmAtraso: 0, mesesEmAtraso: 0, desde: null, mesesEmFalta: [],
    ultimoMesPago: null, rendaMensal: ficha.rendaMensal,
    tira: lastMonthsKeys(12, `${snap.hoje.slice(0, 7)}-01`).map((chave) => ({ chave, estado: "fora" })),
  };
  const atualizacao = raw.rentUpdates.filter((u) => ids.includes(u.contract_id) && u.effective_date <= snap.hoje)
    .map((u) => u.effective_date).sort().at(-1) ?? null;
  const datas = raw.payments.filter((p) => ids.includes(p.contract_id) && p.amount > 0).map((p) => p.received_date);
  const contratos = ficha.contratos.filter((c) => c.contract.status === "ativo").map(({ contract, property }) => ({
    contract, property, month: devedor?.contratos.find((c) => c.contract.id === contract.id)?.desde
      ?? `${snap.hoje.slice(0, 7)}-01`, expected: snap.expectedByContract[contract.id] ?? contract.rent,
  }));
  const primeira = ficha.contratos.find((c) => c.contract.status === "ativo") ?? ficha.contratos[0];
  const predio = primeira ? chaveDoPredio(primeira.property.matriz_article, primeira.property.id).chave : null;
  const nomePredio = predio ? resumirPredios(snap).find((p) => p.chave === predio)?.nome : undefined;
  const ativos = snap.ativos.filter((a) => contratos.some((c) => c.contract.id === a.activeContract?.id));
  return { snap, ficha, linha, devedor, atualizacao, contratos, ativos, isAdmin,
    predio: predio && nomePredio ? { chave: predio, nome: nomePredio } : null,
    dia: diaHabitual(datas, snap.hoje) };
}

function Contratos({ ficha }: { ficha: NonNullable<ReturnType<typeof fichaDoInquilino>> }) {
  if (ficha.contratos.length < 2) return null;
  return <Seccao titulo="Contratos"><div className="divide-y divide-regua">
    {ficha.contratos.map(({ contract, property }) => <Linha key={contract.id}
      href={`/arquivo?fracao=${property.id}`} titulo={nomeDaFracao(property)} sub={contract.pf_contract_no}
      valor={<Money value={contract.rent} />} etiqueta={contract.status === "ativo" ? "Ativo" : "Cessado"} />)}
  </div></Seccao>;
}

export default async function InquilinoPage({ params }: { params: Promise<{ chave: string }> }) {
  const { chave } = await params;
  // O URL leva o id opaco (`idPublico`); o formato antigo `nif:`/`nome:` continua a abrir.
  const f = await carregarFicha(chave);
  return <div className="mx-auto w-full max-w-2xl space-y-5 tabular-nums">
    <CabecalhoInquilino linha={f.linha} predio={f.predio} hoje={f.snap.hoje} />
    <CartasInquilino atrasos={f.devedor?.contratos ?? []} />
    <FactosInquilino ficha={f.ficha} atualizacao={f.atualizacao} diaHabitual={f.dia}
      ativos={f.ativos} isAdmin={f.isAdmin} />
    {f.isAdmin && <RegistarPagamento contratos={f.contratos} />}
    <details className="rounded-[20px] bg-carta px-4 py-2 text-sm text-tinta-2">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-tinta">Detalhes</summary>
      <div className="space-y-4 pb-3">
        <Tira meses={f.linha.tira} tamanho="m" rotulos />
        {f.ficha.porNome && <p>Sem NIF registado, esta ficha agrupa contratos pelo nome e pode juntar homónimos.</p>}
        <Contratos ficha={f.ficha} />
      </div>
    </details>
  </div>;
}
