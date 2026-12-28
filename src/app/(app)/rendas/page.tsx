import Link from "next/link";
import { Lede } from "@/components/kit";
import { ListaDeRendas } from "@/components/rendas/lista";
import { seccoesDeRendas } from "@/components/rendas/seccoes";
import { buttonClass } from "@/components/ui";
import { getSession } from "@/lib/data";
import { getSnapshot } from "@/lib/portfolio";
import { inquilinosSemInformacao } from "@/lib/portfolio/contagens";
import { linhasDeRendas } from "@/lib/portfolio/rendas";

export const dynamic = "force-dynamic";

export default async function Rendas() {
  const [snap, { isAdmin }] = await Promise.all([getSnapshot(), getSession()]);
  return <div className="mx-auto w-full min-w-0 max-w-2xl space-y-5 pb-16 tabular-nums md:pb-0">
    <Lede title="Rendas" />
    <ListaDeRendas seccoes={seccoesDeRendas(linhasDeRendas(snap))} hoje={snap.hoje}
      devedoresSemRecibos={inquilinosSemInformacao(snap).devedores} />
    {isAdmin && <Link href="/rendas/extrato" className={buttonClass({ variant: "outline" })}>
      Extrato mês a mês
    </Link>}
  </div>;
}
