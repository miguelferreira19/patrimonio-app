import { Lede } from "@/components/kit";
import { ListaCobranca, ListaRendaContrato } from "@/components/cartas/listas";
import { getSnapshotComRaw } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export default async function CartasPage() {
  const { snap, raw } = await getSnapshotComRaw();
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <Lede title="Cartas" />
    <ListaCobranca snap={snap} />
    <ListaRendaContrato snap={snap} temCoeficiente={raw.coefficients.length > 0} />
  </div>;
}
