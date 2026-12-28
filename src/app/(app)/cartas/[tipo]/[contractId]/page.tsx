import Link from "next/link";
import { notFound } from "next/navigation";
import { AcoesDaCarta, CopiarMensagem } from "@/components/cartas/acoes";
import { construirCarta, contextoDasCartas, dadosDaCarta, tipoDeCarta, type QueryCarta, type TipoDeCarta } from "@/components/cartas/dados";
import { LeituraCarta, PlanoAcordo } from "@/components/cartas/leitura";
import { FaltaNoRemetente, NotaDaCarta, PaginaDaCarta } from "@/components/cartas/pagina";
import { getSession } from "@/lib/data";
import { MINUTAS, textoCurto } from "@/lib/minutas";
import { faltaNoRemetente } from "@/lib/minutas-folha";
import { planoDoAcordo, sugestaoDeCarta } from "@/lib/portfolio/cartas";
import { chaveDaCartaDeCobranca, feitosDaCarteira } from "@/lib/portfolio/feito";

export const dynamic = "force-dynamic";

/** As outras cartas que servem para a mesma dívida: a resolução fica a um toque. */
function OutrasCartas({ tipo, contractId, meses }: { tipo: TipoDeCarta; contractId: string; meses: number }) {
  const outras = [...sugestaoDeCarta(meses).opcoes, "acordo" as const].filter((t) => t !== tipo);
  return <nav aria-label="Outras cartas">
    <h2 className="font-display text-lg font-bold">Outras cartas</h2>
    <ul>{outras.map((t) => <li key={t}><Link href={`/cartas/${t}/${contractId}`}
      className="inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-2">
      {MINUTAS[t].label}</Link></li>)}</ul>
  </nav>;
}

export default async function CartaPage({ params, searchParams }: {
  params: Promise<{ tipo: string; contractId: string }>; searchParams: Promise<QueryCarta>;
}) {
  const [{ tipo, contractId }, query, { isAdmin }] = await Promise.all([params, searchParams, getSession()]);
  if (!tipoDeCarta(tipo)) notFound();
  const ctx = await contextoDasCartas();
  const base = dadosDaCarta(ctx, contractId);
  if (!base) notFound();
  const { dados, atraso } = base, spec = MINUTAS[tipo];
  if (!dados) return <PaginaDaCarta titulo={spec.label}>
    <p className="vazio rounded-2xl bg-carta p-5 text-base">Sem senhorio associado</p>
  </PaginaDaCarta>;
  let minuta;
  try { minuta = construirCarta(tipo, dados, query); }
  catch (error) {
    return <PaginaDaCarta titulo={spec.label}>
      <PlanoAcordo query={query} hoje={dados.hoje} />
      <div role="alert" className="vazio text-base text-perda">{error instanceof Error ? error.message : "Plano inválido"}</div>
    </PaginaDaCarta>;
  }
  const pesquisa = tipo === "acordo" ? `?${new URLSearchParams(Object.entries(planoDoAcordo(query, dados.hoje))
    .map(([k, v]) => [k, String(v)]))}` : "";
  // Só a cobrança tem estado "feito"; sem atraso não há chave.
  const chave = tipo !== "oposicao" && tipo !== "revogacao" && tipo !== "cessao" && atraso ? chaveDaCartaDeCobranca(tipo, atraso) : null;
  return <PaginaDaCarta titulo={spec.label}
    avisos={<FaltaNoRemetente falta={faltaNoRemetente(minuta, dados)} isAdmin={isAdmin} />}
    folha={<LeituraCarta minuta={minuta} dados={dados} />}>
    {tipo === "acordo" && <PlanoAcordo query={query} hoje={dados.hoje} />}
    <NotaDaCarta nota={minuta.nota} registada={spec.envio === "registada"} />
    <AcoesDaCarta href={`/api/minuta/${tipo}/${contractId}${pesquisa}`} chaves={chave ? [chave] : []}
      feitaEm={(chave && feitosDaCarteira(ctx.snap.insightState).get(chave)) || null} isAdmin={isAdmin} />
    {tipo === "lembrete" && <CopiarMensagem texto={textoCurto("lembrete", dados, dados.divida!)} />}
    {chave && atraso && <OutrasCartas tipo={tipo} contractId={contractId} meses={atraso.meses} />}
  </PaginaDaCarta>;
}
