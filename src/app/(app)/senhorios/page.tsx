import { redirect } from "next/navigation";
import { LandlordFormButton } from "@/components/forms";
import { contar } from "@/components/imoveis/modelo";
import { Lede, Seccao } from "@/components/kit";
import { CartaoSenhorio, LinhaSemFracoes } from "@/components/senhorios/cartao";
import { contasDosSenhorios } from "@/components/senhorios/contas";
import { Notas } from "@/components/senhorios/notas";
import { TotalDaFamilia } from "@/components/senhorios/total";
import { getSession } from "@/lib/data";
import { nomeProprio } from "@/lib/format";
import { getSnapshotComRaw } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export default async function SenhoriosPage() {
  // Admin-only com redirect, antes de ler dados.
  const { isAdmin } = await getSession();
  if (!isAdmin) redirect("/");

  const { snap, raw } = await getSnapshotComRaw();
  const contas = contasDosSenhorios(raw, snap.hoje, snap.ativos);
  const { senhorios, semMorada, ano } = contas;
  const comFracoes = senhorios.filter((s) => s.nFracoes > 0);
  const semFracoes = senhorios.filter((s) => s.nFracoes === 0);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
      <Lede title="Senhorios" actions={<span className="[&>button]:min-h-11"><LandlordFormButton /></span>} />
      {senhorios.length === 0 ? (
        <div className="vazio rounded-[20px] bg-carta p-5 text-sm text-tinta-2">Ainda não há senhorios.</div>
      ) : (
        <>
          <TotalDaFamilia familia={contas.familia} ano={ano} />
          {semMorada.length > 0 && (
            <div className="rounded-[20px] bg-carta px-4 py-3.5 text-sm">
              <p className="font-semibold">
                Falta a morada de {contar(semMorada.length, "senhorio", "senhorios")}. As cartas saem sem remetente.
              </p>
              <p className="text-tinta-2">{semMorada.map((l) => nomeProprio(l.name)).join(", ")}</p>
            </div>
          )}
          <ul className="space-y-3">
            {comFracoes.map((s) => <CartaoSenhorio key={s.landlord.id} conta={s} ano={ano} />)}
          </ul>
          {semFracoes.length > 0 && (
            <Seccao titulo="Sem frações">
              <ul className="divide-y divide-regua rounded-[20px] bg-carta px-4">
                {semFracoes.map((s) => <LinhaSemFracoes key={s.landlord.id} conta={s} ano={ano} />)}
              </ul>
            </Seccao>
          )}
          <Notas {...contas} />
        </>
      )}
    </div>
  );
}
