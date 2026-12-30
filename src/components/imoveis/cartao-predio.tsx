import { Barra, Linha } from "@/components/kit";
import { cn } from "@/lib/cn";
import { fmtEur, fmtPct } from "@/lib/format";
import type { OrdemImoveis, ResumoPredio } from "@/lib/portfolio/imoveis";
import { arredondarValor } from "@/lib/portfolio/valor";
import { contar, destinoDoPredio, selosDoPredio, tomDoPredio } from "./modelo";

const TOM = { perda: "font-semibold text-perda", futuro: "font-semibold text-futuro", neutro: "font-semibold text-tinta", confirmado: "" };

/** O número da ordem escolhida à cabeça, e o outro por baixo, sempre com a unidade. */
export function numerosDoPredio(p: ResumoPredio, ordem: OrdemImoveis) {
  const valor = p.valor.valor > 0 ? `${fmtEur(arredondarValor(p.valor.valor))}${p.valor.fonte === "financas" ? " nas Finanças" : ""}` : null;
  const renda = p.renda > 0 ? `${fmtEur(p.renda)}/mês` : null;
  const { rendimento } = p.valor;
  if (ordem === "rendimento" && rendimento !== null) return [`${fmtPct(rendimento, 1)}/ano`, renda];
  return (ordem === "renda" ? [renda, valor] : [valor, renda]).sort((a, b) => Number(!a) - Number(!b));
}

/** O que a barra mede: só a grandeza da ordem, para nunca comparar euros de renda com euros de valor. */
export const medidaDoPredio = (p: ResumoPredio, ordem: OrdemImoveis) =>
  ordem === "renda" ? p.renda : ordem === "rendimento" ? p.valor.rendimento ?? 0 : p.valor.valor;

/** Um prédio em duas linhas. No telemóvel, uma barra faz as vezes do mapa. */
export function CartaoPredio({ p, nome, ordem, maximo }: {
  p: ResumoPredio; nome: string; ordem: OrdemImoveis; maximo: number;
}) {
  const [primeiro, segundo] = numerosDoPredio(p, ordem);
  const medida = medidaDoPredio(p, ordem), tom = tomDoPredio(p), selos = selosDoPredio(p);
  return <Linha href={destinoDoPredio(p)} titulo={nome}
    sub={<>
      {p.fracoes.length > 1 && selos[0].tom === "confirmado" && `${contar(p.fracoes.length, "fração", "frações")} · `}
      {selos.map((s, i) => <span key={s.texto}>{i > 0 && " · "}<span className={cn("whitespace-nowrap", TOM[s.tom])}>{s.texto}</span></span>)}
    </>}
    valor={primeiro && <span className="block text-right">
      {primeiro}
      {segundo && <span className="mt-0.5 block font-sans text-[13px] font-medium text-tinta-2">{segundo}</span>}
    </span>}>
    {medida > 0 && <div aria-hidden className={cn("md:hidden", tom === "neutro" && "opacity-40")}>
      <Barra parte={medida} total={maximo} tom={tom === "neutro" ? "tinta" : tom} />
    </div>}
  </Linha>;
}

export function ListaTerrenos({ predios, nomes }: { predios: ResumoPredio[]; nomes: Record<string, string> }) {
  return <ul className="divide-y divide-regua rounded-[20px] bg-carta px-4">
    {predios.map((p) => <li key={p.chave}>
      <Linha href={destinoDoPredio(p)} titulo={nomes[p.chave]} sub={contar(p.fracoes.length, "terreno", "terrenos")} />
    </li>)}
  </ul>;
}
