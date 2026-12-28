// O índice da pesquisa global (V4 F7). A filtragem é feita no browser com a mesma função
// pura (`procurar`), sem ir à BD por cada tecla. Dois pedidos, para o arquivo não atrasar
// o resto: sem parâmetros vêm pessoas, casas e prédios; com `?docs=1` vêm os documentos.
import { BUCKET, escopoSeguro, partirCaminho } from "@/lib/documentos";
import { getSession } from "@/lib/data";
import { getSnapshot, getSnapshotLeve } from "@/lib/portfolio";
import { construirIndice, indiceDeDocumentos } from "@/lib/portfolio/pesquisa";

export const dynamic = "force-dynamic";

const PAGINA = 1000;
const SEM_CACHE = { "Cache-Control": "no-store" };

type Cliente = Awaited<ReturnType<typeof getSession>>["supabase"];

/** Só os caminhos, sem assinar URLs: o resultado abre o Arquivo. null se a listagem falhar. */
async function listarArquivo(supabase: Cliente) {
  const caminhos: string[] = [];
  for (let offset = 0; ; offset += PAGINA) {
    const { data, error } = await supabase.storage.from(BUCKET)
      .list("", { limit: PAGINA, offset, sortBy: { column: "name", order: "asc" } });
    if (error || !data) return null;
    for (const o of data) if (o.id && o.name !== ".emptyFolderPlaceholder") caminhos.push(o.name);
    if (data.length < PAGINA) return caminhos;
  }
}

export async function GET(pedido: Request) {
  const { user, isAdmin, supabase } = await getSession();
  if (!user) return new Response("Sessão expirada.", { status: 403, headers: SEM_CACHE });
  if (new URL(pedido.url).searchParams.get("docs") !== "1") {
    return Response.json(construirIndice(await getSnapshot()), { headers: SEM_CACHE });
  }
  const [snap, caminhos] = await Promise.all([getSnapshotLeve(), listarArquivo(supabase)]);
  if (!caminhos) return new Response("Arquivo indisponível.", { status: 502, headers: SEM_CACHE });
  // Como em /arquivo: o que não é de nenhuma casa (geral ou artigo desconhecido) é só do admin.
  const comCasa = new Set(snap.ativos.flatMap((a) =>
    a.property.matriz_article ? [escopoSeguro(a.property.matriz_article)] : []));
  const docs = caminhos
    .map((path) => ({ path, ...partirCaminho(path) }))
    .filter((d) => isAdmin || comCasa.has(d.escopo));
  return Response.json(indiceDeDocumentos(snap, docs), { headers: SEM_CACHE });
}
