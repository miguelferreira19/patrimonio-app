import Link from "next/link";
import { Seccao } from "@/components/kit";
import { buttonClass } from "@/components/ui";
import { cartaSugerida, ROTULO_DA_CARTA_SUGERIDA } from "@/lib/portfolio/carta-sugerida";
import type { ContratoEmAtraso } from "@/lib/portfolio/inquilinos";
import { rotuloDaFracao } from "@/lib/portfolio/predios";

/** A carta sugerida para cada contrato em atraso, pelos meses em falta (não pelo diário). */
export function CartasInquilino({ atrasos }: { atrasos: ContratoEmAtraso[] }) {
  if (atrasos.length === 0) return null;
  return <Seccao titulo="Cartas">
    <ul className="space-y-3">{atrasos.map((a) => {
      const tipo = cartaSugerida(a.meses);
      return <li key={a.contract.id} className="space-y-2 rounded-[20px] bg-carta p-4">
        <p className="text-sm text-tinta-2">{rotuloDaFracao(a.property)}</p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/cartas/${tipo}/${a.contract.id}`} className={buttonClass({ variant: "danger" })}>
            Abrir {ROTULO_DA_CARTA_SUGERIDA[tipo]}
          </Link>
          <Link href={`/cartas/acordo/${a.contract.id}`} className={buttonClass({ variant: "outline" })}>
            Acordo de pagamento
          </Link>
        </div>
      </li>;
    })}</ul>
  </Seccao>;
}
