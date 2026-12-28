import { Money, Seccao, Tira } from "@/components/kit";
import type { LinhaDeRenda } from "@/lib/portfolio/rendas";
import { contagemDeEstados, listaDeMeses, mesesPorEsclarecer } from "./dados";

/** N.os 18 e 3: a tira à vista, com o total e os estados por palavras. */
export function UltimosMeses({ tira, recebido }: { tira: LinhaDeRenda["tira"]; recebido: number }) {
  const contagem = contagemDeEstados(tira);
  if (!contagem && !recebido) return null;
  const esclarecer = mesesPorEsclarecer(tira);
  return <Seccao titulo="Últimos 12 meses">
    <div className="space-y-3 rounded-[20px] bg-carta p-4">
      {recebido > 0 && <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-tinta-2">
        Recebido (líquido) <Money value={recebido} escala="lg" />
      </p>}
      {contagem && <Tira meses={tira} tamanho="m" rotulos />}
      {contagem && <p className="text-sm font-semibold">{contagem}</p>}
      {esclarecer.length > 0 && <div className="text-sm text-tinta-2">
        <p>Por esclarecer: {listaDeMeses(esclarecer)}</p>
        <p>Sem recibo, mas há meses pagos depois. Não conta para a dívida.</p>
      </div>}
    </div>
  </Seccao>;
}
