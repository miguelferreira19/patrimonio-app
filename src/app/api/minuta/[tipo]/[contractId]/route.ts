import { NextResponse } from "next/server";
import { cartaDeSubida, construirCarta, contextoDasCartas, dadosDaCarta, tipoDeCarta } from "@/components/cartas/dados";
import { respostaDocx } from "@/components/cartas/documento";
import { getSession } from "@/lib/data";
import { paragrafosDaFolha } from "@/lib/minutas-docx";
import { montarFolha } from "@/lib/minutas-folha";
import { MINUTAS, MINUTA_RENDA, isMinutaTipo, type Minuta, type MinutaDados } from "@/lib/minutas";

export const dynamic = "force-dynamic";

function documento(minuta: Minuta, dados: MinutaDados, etiqueta: string, fracao: string) {
  return respostaDocx(paragrafosDaFolha(montarFolha(minuta, dados)), [etiqueta, fracao, dados.hoje]);
}

export async function GET(req: Request, { params }: {
  params: Promise<{ tipo: string; contractId: string }>;
}) {
  const { tipo, contractId } = await params;
  if (tipo !== "renda" && !isMinutaTipo(tipo)) return new Response("Minuta desconhecida.", { status: 404 });
  const { user } = await getSession();
  if (!user) return new Response("Sessão expirada.", { status: 403 });
  const ctx = await contextoDasCartas();
  const base = dadosDaCarta(ctx, contractId);
  if (!base) return new Response("Contrato não encontrado.", { status: 404 });
  const { dados, property } = base;
  if (!dados) return new Response(
    "Esta fração não tem senhorio associado, por isso a carta ficaria sem remetente. " +
    "Associa um proprietário na ficha da fração e volta a tentar.", { status: 409 });
  if (tipo === "renda") {
    const subida = cartaDeSubida(ctx, contractId);
    if (subida.motivo !== undefined) return NextResponse.redirect(new URL(`/carta/${contractId}`, req.url));
    return documento(subida.minuta, subida.dados, MINUTA_RENDA.label, property.name);
  }
  const query = new URL(req.url).searchParams;
  let minuta: Minuta;
  try {
    minuta = tipoDeCarta(tipo) ? construirCarta(tipo, dados, {
      prestacoes: query.get("prestacoes") ?? undefined, primeira: query.get("primeira") ?? undefined,
    }) : MINUTAS[tipo].construir(dados);
  } catch (error) {
    return new Response(error instanceof Error ? error.message : "Plano inválido.", { status: 400 });
  }
  return documento(minuta, dados, MINUTAS[tipo].label, property.name);
}
