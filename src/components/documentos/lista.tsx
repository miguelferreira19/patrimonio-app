// A LISTA de documentos arquivados, partilhada pelo arquivo (`/arquivo`) e pela ficha da fração.
//
// Server component, sem hooks. A leitura do bucket vive aqui em vez de em cada página
// porque é sempre a mesma sequência (um `list()` da raiz, um `createSignedUrls()` em lote)
// e porque a convenção de caminhos plana só é óbvia num sítio: ver `lib/documentos.ts`.

import { ApagarDocumento } from "./acoes";
import { LinhaDocumento } from "./linha";
import { comTituloRepetido } from "./modelo";
import { fmtDate } from "@/lib/format";
import { BUCKET, partirCaminho, tituloDoDocumento } from "@/lib/documentos";
import type { createClient } from "@/lib/supabase/server";

type Cliente = Awaited<ReturnType<typeof createClient>>;

/** Uma hora chega para ler ou descarregar; renova-se a cada visita à página. */
const VALIDADE_LINK = 3600;

export interface DocumentoArquivado {
  path: string;
  escopo: string;
  nome: string;
  url: string | null;
  bytes: number | null;
  atualizado: string | null;
}

/** Tudo o que está no bucket, já com links assinados. `erro` é verdadeiro enquanto o
 *  bucket não existir (o bloco "V3 · DOCUMENTOS" do schema.sql ainda por colar) — quem
 *  chama decide se o diz ou se se cala. */
export async function lerArquivo(
  supabase: Cliente,
): Promise<{ erro: boolean; docs: DocumentoArquivado[] }> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .list("", { limit: 1000, sortBy: { column: "name", order: "asc" } });
  if (error) return { erro: true, docs: [] };

  const objetos = (data ?? []).filter((o) => o.id && o.name !== ".emptyFolderPlaceholder");
  if (objetos.length === 0) return { erro: false, docs: [] };

  const { data: urls } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(objetos.map((o) => o.name), VALIDADE_LINK);
  const urlPorPath = new Map<string, string>();
  for (const u of urls ?? []) if (u.signedUrl) urlPorPath.set(u.path ?? "", u.signedUrl);

  return {
    erro: false,
    docs: objetos.map((o) => ({
      path: o.name,
      ...partirCaminho(o.name),
      url: urlPorPath.get(o.name) ?? null,
      bytes: (o.metadata?.size ?? null) as number | null,
      atualizado: (o.updated_at ?? o.created_at ?? null) as string | null,
    })),
  };
}

function tamanho(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} kB`;
}

export function ListaDocumentos({
  docs,
  isAdmin,
}: {
  docs: DocumentoArquivado[];
  isAdmin: boolean;
}) {
  const repetidos = comTituloRepetido(docs);
  return (
    <ul className="divide-y divide-regua">
      {docs.map((f) => (
        <LinhaDocumento
          key={f.path}
          nome={f.nome}
          titulo={tituloDoDocumento(f.nome)}
          url={f.url}
          repetido={repetidos.has(f.path)}
          detalhe={[f.atualizado ? fmtDate(f.atualizado.slice(0, 10)) : "", tamanho(f.bytes)]
            .filter(Boolean)
            .join(" · ")}
          acao={isAdmin && <ApagarDocumento path={f.path} nome={f.nome} />}
        />
      ))}
    </ul>
  );
}
