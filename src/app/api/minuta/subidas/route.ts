import { cartaDeSubida, contextoDasCartas } from "@/components/cartas/dados";
import { respostaDocx } from "@/components/cartas/documento";
import { getSession } from "@/lib/data";
import type { DocxParagrafo } from "@/lib/docx";
import { MINUTA_RENDA } from "@/lib/minutas";
import { paragrafosDaFolha } from "@/lib/minutas-docx";
import { montarFolha } from "@/lib/minutas-folha";

export const dynamic = "force-dynamic";

const MAXIMO = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Todas as cartas de subida pedidas, num só .docx, uma por página (n.º 35). */
export async function GET(req: Request) {
  const { user } = await getSession();
  if (!user) return new Response("Sessão expirada.", { status: 403 });
  const ids = (new URL(req.url).searchParams.get("c") ?? "").split(",");
  if (ids.length > MAXIMO || !ids.every((id) => UUID.test(id)) || new Set(ids).size !== ids.length) {
    return new Response("Pedido de cartas inválido.", { status: 400 });
  }
  const ctx = await contextoDasCartas();
  const paragrafos: DocxParagrafo[] = [];
  for (const id of ids) {
    const carta = cartaDeSubida(ctx, id);
    if (carta.motivo !== undefined) return new Response(carta.motivo, { status: 409 });
    const [primeiro, ...resto] = paragrafosDaFolha(montarFolha(carta.minuta, carta.dados));
    paragrafos.push({ ...primeiro, quebraAntes: paragrafos.length > 0 }, ...resto);
  }
  return respostaDocx(paragrafos, [MINUTA_RENDA.label, ctx.snap.hoje]);
}
