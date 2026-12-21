import Link from "next/link";
import { Lede } from "@/components/kit";
import { LinhaDaRenda } from "@/components/rendas/linha";
import { PesquisaDeRendas } from "@/components/rendas/pesquisa";
import { seccoesDeRendas } from "@/components/rendas/seccoes";
import { buttonClass } from "@/components/ui";
import { getSession } from "@/lib/data";
import { getSnapshot } from "@/lib/portfolio";
import { linhasDeRendas } from "@/lib/portfolio/rendas";

export const dynamic = "force-dynamic";

export default async function Rendas() {
  const [snap, { isAdmin }] = await Promise.all([getSnapshot(), getSession()]);
  const seccoes = seccoesDeRendas(linhasDeRendas(snap)).map((s) => ({
    id: s.id, titulo: s.titulo,
    linhas: s.linhas.map((linha) => ({ chave: linha.chave, nome: linha.nome,
      renda: linha.rendaMensal, atraso: linha.valorEmAtraso,
      conteudo: <LinhaDaRenda linha={linha} hoje={snap.hoje} /> })),
  }));
  return <div className="mx-auto w-full min-w-0 max-w-2xl space-y-5 pb-16 tabular-nums md:pb-0">
    <Lede title="Rendas" />
    <PesquisaDeRendas seccoes={seccoes} vazio="Ainda não há rendas" />
    {isAdmin && <Link href="/rendas/extrato" className={buttonClass({ variant: "outline" })}>
      Extrato mês a mês
    </Link>}
  </div>;
}
