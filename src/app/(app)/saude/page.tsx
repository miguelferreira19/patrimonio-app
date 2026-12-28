import { redirect } from "next/navigation";
import { ocorrenciasDaCarteira } from "@/components/saude/dados";
import { listaDaSaude } from "@/components/saude/modelo";
import { Painel } from "@/components/saude/painel";
import { getSession } from "@/lib/data";
import { getSnapshot } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export default async function SaudePage({ searchParams }: { searchParams: Promise<{ gravidade?: string }> }) {
  const [{ gravidade }, { isAdmin }] = await Promise.all([searchParams, getSession()]);
  // Só admin, com redirect antes de ler a carteira.
  if (!isAdmin) redirect("/");
  const snap = await getSnapshot();
  return <Painel lista={listaDaSaude(ocorrenciasDaCarteira(snap), gravidade, snap.nomesCurtos)} />;
}
