import Link from "next/link";
import { redirect } from "next/navigation";
import { Acoes } from "@/components/fracao/acoes";
import { carregarFracao } from "@/components/fracao/dados";
import { Detalhes } from "@/components/fracao/detalhes";
import { ContratosAnteriores, Documentos } from "@/components/fracao/seccoes";
import { Numeros, Topo } from "@/components/fracao/topo";
import { getSnapshot } from "@/lib/portfolio";
import { chaveDoInquilino, rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import { chaveDoPredio } from "@/lib/portfolio/predios";

export const dynamic = "force-dynamic";

export default async function FracaoPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, snap] = await Promise.all([params, getSnapshot()]);
  // Com contrato ativo, a ficha da fração é a do inquilino; aqui só ficam as frações sem contrato.
  const contrato = snap.ativos.find((a) => a.property.id === id)?.activeContract;
  if (contrato) redirect(rotaDoInquilino(chaveDoInquilino(contrato)));
  const dados = await carregarFracao(id);
  const { chave } = chaveDoPredio(dados.property.matriz_article, id);
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <nav aria-label="Localização">
      <Link href={`/imoveis/${encodeURIComponent(chave)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-tinta-2">‹ Prédio</Link>
    </nav>
    <Topo dados={dados} />
    <Numeros dados={dados} />
    <Acoes dados={dados} />
    <ContratosAnteriores dados={dados} />
    <Documentos dados={dados} />
    <Detalhes dados={dados} />
  </div>;
}
