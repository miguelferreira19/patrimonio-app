import { criarDocx, nomeDeFicheiro, type DocxParagrafo } from "@/lib/docx";

/** A resposta de descarga das duas rotas de minutas. */
export function respostaDocx(paragrafos: DocxParagrafo[], nome: string[]) {
  const ficheiro = criarDocx(paragrafos);
  return new Response(new Uint8Array(ficheiro), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "Content-Disposition": `attachment; filename="${nomeDeFicheiro(nome)}"`,
    "Content-Length": String(ficheiro.length), "Cache-Control": "no-store",
  } });
}
