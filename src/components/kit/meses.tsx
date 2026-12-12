import { Badge } from "@/components/ui";
import { monthLabel } from "@/lib/format";

/** Os meses em atraso como pílulas ("out", "nov"). O ano só aparece quando não é o corrente. */
export function MesesEmFalta({ meses, hoje }: { meses: string[]; hoje: string }) {
  return <span className="flex flex-wrap gap-1.5">
    {meses.map((mes) => <Badge key={mes} tone="perda">{monthLabel(mes, mes.slice(0, 4) !== hoje.slice(0, 4))}</Badge>)}
  </span>;
}
