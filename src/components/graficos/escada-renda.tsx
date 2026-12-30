import { Money } from "@/components/kit";
import { cn } from "@/lib/cn";

// Componente de servidor, só números. O desenho é decorativo, o texto diz tudo.

const PONTO = "size-3 rounded-full";
const MARCAS = {
  hoje: cn(PONTO, "bg-tinta"),
  esteAno: "h-3 w-px bg-tinta-2",
  maximo: cn(PONTO, "bg-futuro"),
  novo: cn(PONTO, "border-2 border-futuro bg-papel"),
};

export function EscadaDeRenda({ hoje, esteAno, maximo, novo }: {
  hoje: number;
  esteAno?: number | null;
  maximo: number | null;
  /** Possível num contrato novo. */
  novo?: number | null;
}) {
  const degraus = [
    { id: "hoje" as const, nome: "hoje", valor: hoje },
    { id: "esteAno" as const, nome: "só um ano", valor: esteAno === maximo ? null : esteAno },
    { id: "maximo" as const, nome: "máximo", valor: maximo },
    { id: "novo" as const, nome: "contrato novo", valor: novo },
  ].filter((d): d is typeof d & { valor: number } => d.valor != null);
  const de = hoje * 0.9, largura = Math.max(...degraus.map((d) => d.valor)) - de;
  const pos = (v: number) => (largura > 0 ? Math.max(0, Math.min(1, (v - de) / largura)) * 100 : 0);
  return <div className="mt-2">
    <div aria-hidden="true" className="relative mx-[6px] h-4">
      <span className="absolute inset-x-0 top-1/2 h-px bg-regua" />
      {/* Ao contrário da lista, para "hoje" ficar por cima quando os pontos se juntam. */}
      {[...degraus].reverse().map((d) => <span key={d.id} style={{ left: `${pos(d.valor)}%` }}
        className={cn("absolute top-1/2 -translate-x-1/2 -translate-y-1/2", MARCAS[d.id])} />)}
    </div>
    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] tabular-nums">
      {degraus.map((d) => <span key={d.id} className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className={MARCAS[d.id]} />
        {d.nome} <Money value={d.valor} decimals={Number.isInteger(d.valor) ? 0 : 2} className="text-[length:inherit]" />
      </span>)}
    </p>
  </div>;
}
