// Rota antiga: os documentos vivem em /arquivo.
import { redirect } from "next/navigation";

export default async function Documentos({ searchParams }: { searchParams: Promise<{ fracao?: string }> }) {
  const { fracao } = await searchParams;
  redirect(fracao ? `/arquivo?fracao=${encodeURIComponent(fracao)}` : "/arquivo");
}
