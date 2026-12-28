import { cartaDeSubida, conjuntoDeSubidas, senhoriosSemMorada } from "@/components/cartas/dados";
import { contratosATerminar, ListaCobranca, ListaFimDoContrato, ListaSubidas } from "@/components/cartas/listas";
import { FaltaNoRemetente } from "@/components/cartas/pagina";
import { Lede } from "@/components/kit";
import { getSession } from "@/lib/data";
import { getSnapshotComRaw } from "@/lib/portfolio";
import { rendasBaratas } from "@/lib/portfolio/baratas";
import { cobrancas } from "@/lib/portfolio/cobrar";
import { feitosDaCarteira } from "@/lib/portfolio/feito";

export const dynamic = "force-dynamic";

const emLista = new Intl.ListFormat("pt-PT", { type: "conjunction" });

export default async function CartasPage() {
  const [{ snap, raw }, { isAdmin }] = await Promise.all([getSnapshotComRaw(), getSession()]);
  const { cartas } = rendasBaratas(snap), feitos = feitosDaCarteira(snap.insightState);
  const ctx = { snap, raw, completos: new Map<string, string>() };
  const conjunto = conjuntoDeSubidas(cartas, feitos, (id) => cartaDeSubida(ctx, id).motivo !== undefined);
  const devidas = cobrancas(snap), termos = contratosATerminar(snap);
  const semMorada = senhoriosSemMorada(raw, [...devidas.flatMap((d) => d.cartas.map((c) => c.contratoId)),
    ...cartas.map((c) => c.contratoId), ...termos.map((t) => t.ativo.activeContract!.id)]);
  return <div className="mx-auto w-full max-w-2xl space-y-6 tabular-nums">
    <Lede title="Cartas" />
    <FaltaNoRemetente isAdmin={isAdmin}
      falta={semMorada.length ? `Falta a morada de ${emLista.format(semMorada)} nas cartas` : null} />
    <ListaCobranca snap={snap} />
    <ListaSubidas snap={snap} cartas={cartas} feitos={feitos} conjunto={conjunto} isAdmin={isAdmin} />
    <ListaFimDoContrato snap={snap} />
    {devidas.length + cartas.length + termos.length === 0 &&
      <div className="vazio rounded-2xl bg-carta p-5 text-sm text-tinta-2">Sem cartas disponíveis</div>}
  </div>;
}
