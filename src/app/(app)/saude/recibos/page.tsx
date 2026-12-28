import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/data";
import { getOrphanReceipts } from "@/lib/portfolio/gestao-load";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { Lede } from "@/components/kit/lede";
import { ReceiptCorrection } from "@/components/gestao/recibos";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { isAdmin } = await getSession();
  if (!isAdmin) redirect("/");
  const [receipts, { raw }] = await Promise.all([getOrphanReceipts(), getSnapshotComRaw()]);
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
      <Lede
        title="Recibos sem contrato"
        eyebrow={<Link href="/saude" className="inline-flex min-h-11 items-center underline underline-offset-2">Saúde dos dados</Link>}
      >
        Escolhe o contrato, revê e só depois confirma.
      </Lede>
      {receipts.length ? (
        <ReceiptCorrection
          receipts={receipts}
          contracts={raw.contracts}
          properties={raw.properties}
          landlords={raw.landlords}
        />
      ) : (
        <p className="vazio rounded-[20px] bg-carta p-5 text-sm text-tinta-2">Todos os recibos têm contrato.</p>
      )}
    </div>
  );
}
