import { Download } from "lucide-react";
import { carregarImpostos } from "@/lib/portfolio/financas-load";
import { despesasPorLancar } from "@/lib/portfolio/poupanca";
import { nomeProprio } from "@/lib/format";
import { nomeDaFracao } from "@/lib/portfolio/predios";
import { destinoImpostos } from "@/components/financas/modelo";
import { Lede, Pilulas } from "@/components/kit";
import { buttonClass, EmptyState } from "@/components/ui";
import Resumo from "./resumo";
import Familia from "./familia";
import Poupanca from "./poupanca";
import Aimi from "./decisoes";
import Anexo from "./anexo";

export default async function AnoPage({ params, searchParams, isAdmin }: {
  params: Promise<{ ano: string }>; searchParams: Promise<{ senhorio?: string }>; isAdmin: boolean;
}) {
  const [{ ano: pedido }, sp] = await Promise.all([params, searchParams]);
  const { dados, snap } = await carregarImpostos(parseInt(pedido, 10));
  if (!dados.senhorios.length) return <EmptyState>Ainda não há senhorios registados.</EmptyState>;
  const escolhido = dados.porSenhorio.find((s) => s.landlord.id === sp.senhorio);
  const lista = escolhido ? [escolhido] : dados.porSenhorio;
  const id = escolhido?.landlord.id;
  const nomes = new Map(dados.propriedades.map((p) => [p.id, nomeDaFracao(p)]));
  const destino = (ano: number, senhorio?: string) => destinoImpostos({ ano: String(ano), senhorio });
  const faltam = despesasPorLancar(dados.despesasDosDoisAnos, dados.owners, lista.map((s) => s.landlord.id),
    snap.correntes.map((a) => a.property.id), dados.ano);
  return <div className="space-y-6">
    <Lede nivel={2} title={`IRS ${dados.ano}${escolhido ? ` · ${nomeProprio(escolhido.landlord.name)}` : ""}`}
      actions={escolhido && isAdmin && <a href={`/api/irs?landlord=${id}&year=${dados.ano}`}
        className={buttonClass({ variant: "outline" })}><Download size={15} />Exportar Anexo F</a>} />
    <div data-print="none" className="space-y-2">
      <Pilulas ativo={String(dados.ano)} itens={dados.anos.map((a) => ({
        id: String(a), rotulo: String(a), href: destino(a, id),
      }))} />
      <Pilulas ativo={id ?? "familia"} itens={[
        { id: "familia", rotulo: "Família", href: destino(dados.ano) },
        ...dados.porSenhorio.map(({ landlord: s }) => ({ id: s.id, rotulo: nomeProprio(s.name), href: destino(dados.ano, s.id) })),
      ]} />
    </div>
    <Resumo porAtribuir={escolhido ? undefined : dados.porAtribuir} lista={lista} escolhido={escolhido} ano={dados.ano} anoCorrente={dados.anos[0]} faltam={faltam} nomes={nomes} />
    {!escolhido && <Familia lista={lista} ano={dados.ano} />}
    <Poupanca lista={lista} ano={dados.ano} snap={escolhido ? null : snap} nomes={nomes} />
    <Aimi lista={lista} />
    {escolhido && <Anexo escolhido={escolhido} nomes={nomes} />}
  </div>;
}
