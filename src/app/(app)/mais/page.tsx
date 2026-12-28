import { Suspense } from "react";
import { getSession } from "@/lib/data";
import { pode, ROTULO_PAPEL } from "@/lib/papeis";
import { Lede, Linha, Seccao } from "@/components/kit";
import { Menu, MenuComPendentes } from "@/components/mais/menu";
import { Sair } from "@/components/shell";
import { Ajuda } from "@/components/ajuda";

export const dynamic = "force-dynamic";

export default async function MaisPage() {
  const { user, role } = await getSession();
  return (
    <div className="mx-auto max-w-2xl space-y-8 text-tinta tabular-nums">
      <Lede title="Mais" />
      <Suspense fallback={<Menu role={role} />}><MenuComPendentes role={role} /></Suspense>
      <Seccao titulo="Conta">
        <Linha titulo={user?.email ?? "Conta"} sub={ROTULO_PAPEL[role]} />
        <div className="mt-3 space-y-3">
          <Ajuda admin={pode(role, "administrar")} />
          <Sair />
        </div>
      </Seccao>
    </div>
  );
}
