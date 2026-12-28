import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Figure, Money } from "@/components/kit";
import { Badge } from "@/components/ui";
import { fmtDate, fmtNum, monthLabel, nomeProprio } from "@/lib/format";
import type { Sinal } from "@/lib/controlo";
import type { Contract } from "@/lib/types";
import { agruparSinais, idsPorVer, ligacaoDoContrato, porInquilino, TIPOS_DE_SINAL } from "./modelo";
import { BotoesDoGrupo } from "./lote";
import EstadoSinal from "./estado-sinal";

function UmSinal({ s, estado }: { s: Sinal; estado?: string }) {
  return <li className="pt-2">
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-tinta-2">
      {/* Num mês saltado o `dia` é o mês em falta, não um dia. */}
      <time dateTime={s.dia} className="font-semibold text-tinta">
        {s.tipo === "mes_saltado" || s.dia.length === 7 ? monthLabel(s.dia) : fmtDate(s.dia)}
      </time>
      <span>conta {nomeProprio(s.conta)}</span>
      {s.dias !== undefined && <Figure value={s.dias} unit="dias" />}
      {s.valor !== undefined && <span>diferença <Money value={s.valor} decimals={2} sign /></span>}
      {estado && <Badge tone="confirmado">{estado}</Badge>}
    </p>
    {TIPOS_DE_SINAL[s.tipo].proprio && <p className="mb-1 text-sm text-tinta">{s.texto}</p>}
    <EstadoSinal id={s.id} estado={estado} />
  </li>;
}

export default function Grupo({ grupo, estados, contratos }: {
  grupo: ReturnType<typeof agruparSinais>[number]; estados: ReadonlyMap<string, string>; contratos: Contract[];
}) {
  return <details className="group">
    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden">
      <span className="min-w-0">
        <span className="block text-base font-semibold text-tinta">{grupo.titulo}</span>
        <span className="block text-[13px] text-tinta-2">{grupo.resumo}</span>
      </span>
      <ChevronDown aria-hidden size={20} className="shrink-0 text-tinta-2 group-open:rotate-180" />
    </summary>
    <p className="text-[13px] text-tinta-2">
      {TIPOS_DE_SINAL[grupo.tipo].comum}{grupo.mediana !== undefined && ` Mediana: ${fmtNum(grupo.mediana, Number.isInteger(grupo.mediana) ? 0 : 1)} dias.`}
    </p>
    <BotoesDoGrupo ids={idsPorVer(grupo.sinais, estados)} />
    <ul className="divide-y divide-regua">{[...porInquilino(grupo.sinais)].map(([nome, sinais]) => {
      const href = ligacaoDoContrato(sinais[0].contrato, contratos);
      return <li key={nome} className="py-2">
        <p className="font-semibold text-tinta [overflow-wrap:anywhere]">
          {href ? <Link href={href} className="inline-flex min-h-11 items-center underline underline-offset-2">{nome}</Link> : nome}
        </p>
        <ul>{sinais.map((s) => <UmSinal key={s.id} s={s} estado={estados.get(s.id)} />)}</ul>
      </li>;
    })}</ul>
  </details>;
}
