import Link from "next/link";
import { Bloco, MesesEmFalta, Money } from "@/components/kit";
import { monthLabel, nomeProprio } from "@/lib/format";
import type { LinhaDeRenda } from "@/lib/portfolio/rendas";
import { semContratoAtivo } from "./dados";

const TONS = { em_atraso: "perda", paga: "tinta", por_receber: "tinta", sem_informacao: "neutro" } as const;

/** O estado por extenso: "Em dia · último mês pago: nov 2026" ou "Em atraso: out, nov". */
export function EstadoDoInquilino({ linha, hoje }: { linha: LinhaDeRenda; hoje: string }) {
  const ultimo = linha.ultimoMesPago ? `último mês pago: ${monthLabel(linha.ultimoMesPago)}` : "sem mês pago";
  if (linha.estado === "em_atraso") return <>
    <p className="font-display text-2xl font-bold">Em atraso</p>
    <MesesEmFalta meses={linha.mesesEmFalta} hoje={hoje} />
  </>;
  if (semContratoAtivo(linha)) return <p className="font-display text-2xl font-bold">Contrato cessado</p>;
  if (linha.estado === "sem_informacao") return <p className="font-display text-2xl font-bold">Sem informação · {ultimo}</p>;
  return <p className="font-display text-2xl font-bold">Em dia · {ultimo}</p>;
}

export function CabecalhoInquilino({ linha, predio, hoje }: {
  linha: LinhaDeRenda; predio: { chave: string; nome: string } | null; hoje: string;
}) {
  const atraso = linha.estado === "em_atraso";
  return <Bloco tom={TONS[linha.estado]} tamanho="heroi">
    <Link href={predio ? `/imoveis/${encodeURIComponent(predio.chave)}` : "/imoveis"}
      className="inline-flex min-h-11 items-center self-start text-sm font-semibold">
      ‹ {predio?.nome ?? "Imóveis"}
    </Link>
    <div>
      <h1 className="break-words font-display text-[26px] font-bold leading-tight">{nomeProprio(linha.nome)}</h1>
      <div className="mt-1 text-sm">{linha.fracoes.join(" · ")}</div>
    </div>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-2"><EstadoDoInquilino linha={linha} hoje={hoje} /></div>
      {atraso && <Money value={linha.valorEmAtraso} escala="hero" className="text-inherit text-[clamp(2rem,12vw,60px)]" />}
    </div>
  </Bloco>;
}
