import Link from "next/link";
import type { ReactNode } from "react";
import { Lede } from "@/components/kit";

// A moldura das duas páginas de carta. Tudo menos a folha leva data-print="none".
export function PaginaDaCarta({ titulo, avisos, folha, children }: {
  titulo: string; avisos?: ReactNode; folha?: ReactNode; children?: ReactNode;
}) {
  return <div className="mx-auto w-full max-w-2xl space-y-5 tabular-nums print:max-w-none">
    <div data-print="none" className="space-y-3">
      <Link href="/cartas" className="inline-flex min-h-11 items-center text-sm font-semibold">‹ Cartas</Link>
      <Lede title={titulo} />
      {avisos}
    </div>
    {folha}
    {children && <div data-print="none" className="space-y-4">{children}</div>}
  </div>;
}

export function FaltaNoRemetente({ falta, isAdmin }: { falta: string | null; isAdmin: boolean }) {
  if (!falta) return null;
  return <p className="text-sm text-tinta-2">{falta}.
    {isAdmin && <> <Link href="/senhorios" className="inline-flex min-h-11 items-center font-semibold underline">Preencher em Senhorios</Link></>}
  </p>;
}

export function NotaDaCarta({ nota, registada }: { nota: string; registada: boolean }) {
  return <div className="space-y-2 text-base text-tinta-2">
    <p>{nota}</p>
    <div>{registada ? "Enviar por carta registada com aviso de receção" : "Carta simples"}</div>
  </div>;
}
