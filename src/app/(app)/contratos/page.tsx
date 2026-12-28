import { redirect } from "next/navigation";
import { contratosPorFiltro, ListaDeContratos, rotaDoContrato } from "@/components/contratos/lista";
import { getSnapshot } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ estado?: string; id?: string }> }) {
  const [{ estado, id }, snap] = await Promise.all([searchParams, getSnapshot()]);
  const contrato = id ? contratosPorFiltro(snap).todos.find((c) => c.id === id) : undefined;
  if (contrato) redirect(rotaDoContrato(contrato));
  return <div className="mx-auto w-full max-w-2xl space-y-5 tabular-nums">
    <h1 className="font-display text-[26px] font-bold leading-tight">Contratos</h1>
    <ListaDeContratos snap={snap} estado={estado} />
  </div>;
}
