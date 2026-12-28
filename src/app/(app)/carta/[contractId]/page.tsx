import Link from "next/link";
import { AcoesDaCarta } from "@/components/cartas/acoes";
import { cartaDeSubida, contextoDasCartas, dadosDaCarta, type ContextoDasCartas } from "@/components/cartas/dados";
import { LeituraCarta } from "@/components/cartas/leitura";
import { FaltaNoRemetente, NotaDaCarta, PaginaDaCarta } from "@/components/cartas/pagina";
import { getSession } from "@/lib/data";
import { fmtEur, monthLabel } from "@/lib/format";
import { MINUTA_RENDA } from "@/lib/minutas";
import { faltaNoRemetente } from "@/lib/minutas-folha";
import { feitosDaCarteira } from "@/lib/portfolio/feito";
import { chaveDoInquilino, rotaDoInquilino } from "@/lib/portfolio/inquilinos";

export const dynamic = "force-dynamic";

function Avisos({ ctx, contractId, semRecibosDesde }: {
  ctx: ContextoDasCartas; contractId: string; semRecibosDesde: string | null;
}) {
  const { contract, atraso } = dadosDaCarta(ctx, contractId)!;
  return <>
    {atraso && <Link href={rotaDoInquilino(chaveDoInquilino(contract))}
      className="flex min-h-11 items-center text-base font-semibold text-perda underline underline-offset-2">
      Tem rendas em atraso: {fmtEur(atraso.divida)}
    </Link>}
    {semRecibosDesde && <p className="text-base text-tinta-2">
      Sem recibos desde {monthLabel(semRecibosDesde).toLowerCase()}. Confirma se a renda já subiu.
    </p>}
  </>;
}

export default async function CartaPage({ params }: { params: Promise<{ contractId: string }> }) {
  const [{ contractId }, { isAdmin }] = await Promise.all([params, getSession()]);
  const ctx = await contextoDasCartas();
  const carta = cartaDeSubida(ctx, contractId);
  if (carta.motivo !== undefined) {
    return <PaginaDaCarta titulo={MINUTA_RENDA.label}>
      <p className="vazio rounded-2xl bg-carta p-5 text-base">{carta.motivo}</p>
    </PaginaDaCarta>;
  }
  const { minuta, dados, chaveFeito, semRecibosDesde } = carta;
  return <PaginaDaCarta titulo={MINUTA_RENDA.label}
    avisos={<>
      <FaltaNoRemetente falta={faltaNoRemetente(minuta, dados)} isAdmin={isAdmin} />
      <Avisos ctx={ctx} contractId={contractId} semRecibosDesde={semRecibosDesde} />
    </>}
    folha={<LeituraCarta minuta={minuta} dados={dados} />}>
    <NotaDaCarta nota={minuta.nota} registada />
    <AcoesDaCarta href={`/api/minuta/renda/${contractId}`} chaves={[chaveFeito]}
      feitaEm={feitosDaCarteira(ctx.snap.insightState).get(chaveFeito) ?? null} isAdmin={isAdmin} />
  </PaginaDaCarta>;
}
