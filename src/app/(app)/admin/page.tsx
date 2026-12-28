import { redirect } from "next/navigation";
import { Lede } from "@/components/kit";
import { buttonClass } from "@/components/ui";
import { carregarAdmin } from "@/components/importar/carregar-admin";
import { Dobra } from "@/components/importar/dobra";
import { LargarFicheiro } from "@/components/importar/largar-ficheiro";
import { getSession } from "@/lib/data";
import { fmtDate, fmtNum } from "@/lib/format";
import { coeficientesEmVigor } from "@/lib/rent";
import { CoefficientsCard } from "./coefficients-card";
import { FichasCard } from "./fichas-card";
import { IneCard } from "./ine-card";
import { SyncRentsCard } from "./sync-rents-card";
import { UsersCard } from "./users-card";

export const dynamic = "force-dynamic";

function CopiaDeSeguranca() {
  return (
    <Dobra titulo="Cópia de segurança">
      <p className="text-sm text-tinta-2">
        Descarrega a carteira toda num ficheiro Excel, uma folha por tabela.
      </p>
      <a href="/api/export" className={buttonClass({ variant: "outline" })}>
        Descarregar .xlsx
      </a>
    </Dobra>
  );
}

export default async function AdminPage() {
  const { supabase, isAdmin, user } = await getSession();

  // Admin-only com REDIRECT, antes de qualquer leitura.
  if (!isAdmin || !user) {
    redirect("/");
  }

  const d = await carregarAdmin(supabase);
  const { fracoes, contratos, recibos } = d.contagens;
  const coeficientes = coeficientesEmVigor(d.coeficientes).reverse();

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
      <Lede title="Administração">
        {fmtNum(fracoes, 0)} frações · {fmtNum(contratos, 0)} contratos · {fmtNum(recibos, 0)} recibos
      </Lede>

      <LargarFicheiro landlords={d.landlords} />

      <div className="divide-y divide-regua">
        {d.fichas.length > 0 && (
          <Dobra titulo="Fichas por completar" estado={d.fichas.length}>
            <FichasCard fichas={d.fichas} />
          </Dobra>
        )}
        <Dobra titulo="Rendas pelos recibos">
          <SyncRentsCard />
        </Dobra>
        <Dobra
          titulo="Preços do INE"
          estado={d.ine.total ? `${d.ine.periodos[0]}, atualizado a ${fmtDate(d.ine.atualizado)}` : "sem dados"}
        >
          <IneCard ineCount={d.ine.total} inePeriods={d.ine.periodos} manualBenchmarks={d.manuais} />
        </Dobra>
        <Dobra titulo="Coeficientes" estado={coeficientes[0].year}>
          <CoefficientsCard coefficients={coeficientes} />
        </Dobra>
        <Dobra titulo="Utilizadores" estado={d.profiles.length}>
          <UsersCard profiles={d.profiles} meId={user.id} />
        </Dobra>
        <CopiaDeSeguranca />
      </div>
    </div>
  );
}
