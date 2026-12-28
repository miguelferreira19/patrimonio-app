// "Cartas e acordos" de uma casa com contrato ativo. Só aqui se oferecem cessão e revogação.
import Link from "next/link";
import { enquadrarMinutas, type MinutaChave } from "@/lib/minutas";
import type { Ativo } from "@/lib/portfolio/snapshot";

function cartas(a: Ativo, hoje: string) {
  return enquadrarMinutas({
    hoje,
    temContratoAtivo: a.activeContract !== null,
    inicioContrato: a.activeContract?.start_date ?? null,
    rendaElegivel: a.rendaAtualizavel?.podeEnviarCarta ?? false,
    rendaElegivelDesde: a.rendaAtualizavel?.eligibleSince ?? null,
    // Sem coeficiente registado não há renda sugerida: é o mesmo facto.
    temCoeficiente: (a.rendaAtualizavel?.suggestedRent ?? null) !== null,
    // Um contrato de ritmo próprio (trimestral, por exemplo) não está em atraso.
    mesesEmAtraso: a.arrears && a.arrears.severity !== "ritmo_proprio" ? a.arrears.streak : 0,
  });
}

function Destino({ chave, label, contrato }: { chave: MinutaChave; label: string; contrato: string }) {
  const classes = "flex min-h-11 items-center justify-between gap-3 py-1 text-[15px] font-semibold text-tinta";
  const href = chave === "renda" ? `/carta/${contrato}` : `/cartas/${chave}/${contrato}`;
  return <Link href={href} className={classes}>{label}<span aria-hidden="true">›</span></Link>;
}

export function CartasDaCasa({ ativo, hoje }: { ativo: Ativo; hoje: string }) {
  if (!ativo.activeContract) return null;
  const todas = cartas(ativo, hoje);
  const bloqueadas = todas.filter((m) => m.bloqueio !== null);
  return (
    <details className="rounded-[20px] bg-carta px-4">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Cartas e acordos</summary>
      <ul className="divide-y divide-regua">
        {todas.filter((m) => m.bloqueio === null).map((m) => (
          <li key={m.chave}><Destino chave={m.chave} label={m.label} contrato={ativo.activeContract!.id} /></li>
        ))}
      </ul>
      {bloqueadas.length > 0 && (
        <ul className="space-y-1 border-t border-regua py-3 text-xs text-tinta-3">
          {bloqueadas.map((m) => <li key={m.chave}><span className="text-tinta-2">{m.label}:</span> {m.bloqueio}</li>)}
        </ul>
      )}
    </details>
  );
}
