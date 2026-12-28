import { contar } from "@/components/imoveis/modelo";
import { fmtEur } from "@/lib/format";
import type { Contas } from "./contas";

export function Notas({ ano, partilhadas, nForaDoCorrente, semAtribuicao }: Contas) {
  return <details className="rounded-[20px] bg-carta px-4 py-1 text-sm text-tinta-2">
    <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-tinta">Detalhes</summary>
    <div className="space-y-2 pb-3">
      <p>Recebido é o que chegou à conta, já sem retenção, das rendas dos meses de {ano}.</p>
      {partilhadas && <>
        <p>Frações e renda mensal contam por inteiro em cada titular. Somadas, dão mais do que a família.</p>
        <p>Recebido, despesas e líquido de cada um são a parte dele, pela quota.</p>
      </>}
      {nForaDoCorrente > 0 && <p>
        {contar(nForaDoCorrente, "fração fica", "frações ficam")} fora da contagem e da renda mensal (terrenos,
        rústicos ou vendidas). O que entrou e saiu em {ano} está no total.
      </p>}
      {semAtribuicao > 0 && <p>{fmtEur(semAtribuicao)} de despesas sem titular conhecido ficam fora do total.</p>}
    </div>
  </details>;
}
