import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/** Uma secção da Administração: uma linha fechada, com o estado à vista. */
export function Dobra({ titulo, estado, children }: { titulo: string; estado?: ReactNode; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 text-base font-semibold text-tinta">{titulo}</span>
        <span className="flex items-center gap-2 text-right text-[13px] text-tinta-2">
          {estado}
          <ChevronDown aria-hidden size={20} className="shrink-0 group-open:rotate-180" />
        </span>
      </summary>
      <div className="space-y-3 pb-4 pt-1">{children}</div>
    </details>
  );
}
