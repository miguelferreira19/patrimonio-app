import type { ReactNode } from "react";
import { contar } from "@/components/imoveis/modelo";
import { Money } from "@/components/kit";
import { Button } from "@/components/ui";
import { resumirPlano, type PlanoDeImportacao } from "@/lib/import/plano";
import { fmtEur, monthLabel } from "@/lib/format";

function Aviso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <details className="text-[13px] text-tinta-2 [overflow-wrap:anywhere]">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-tinta">{titulo}</summary>
      {children}
    </details>
  );
}

function Avisos({ plano }: { plano: PlanoDeImportacao }) {
  return (
    <>
      {plano.divergencias.length > 0 && (
        <Aviso titulo={`${contar(plano.divergencias.length, "recibo", "recibos")} com valor diferente do que está na base`}>
          <ul className="space-y-1">
            {plano.divergencias.slice(0, 20).map((d) => (
              <li key={d.receipt_number}>
                {d.receipt_number} ({monthLabel(d.ref_month)}): base {fmtEur(d.valorNaBase, 2)} · ficheiro{" "}
                {fmtEur(d.valorNoFicheiro, 2)}
              </li>
            ))}
          </ul>
          <p className="mt-2">
            Nenhum destes é escrito. O import nunca sobrepõe: se o ficheiro estiver certo, corrige na base à mão.
          </p>
        </Aviso>
      )}
      {plano.matrizesDesconhecidas.length > 0 && (
        <Aviso titulo={`${contar(plano.matrizesDesconhecidas.length, "matriz", "matrizes")} que a app não conhece`}>
          <p>Os recibos entram sem fração e ficam sem contrato até a criares. O import não cria frações.</p>
          <ul className="mt-2 space-y-1">
            {plano.matrizesDesconhecidas.slice(0, 20).map((m) => <li key={m}>{m}</li>)}
          </ul>
        </Aviso>
      )}
      {plano.invalidas.length > 0 && (
        <Aviso titulo={`${contar(plano.invalidas.length, "linha", "linhas")} que não consegui ler`}>
          <ul className="space-y-1">
            {plano.invalidas.slice(0, 20).map((i) => (
              <li key={i.linha}>
                linha {i.linha}: {i.porque}
              </li>
            ))}
          </ul>
        </Aviso>
      )}
    </>
  );
}

export function Diff({ plano, pending, podeImportar, onImportar, onCancelar }: {
  plano: PlanoDeImportacao;
  pending: boolean;
  /** Falso quando não há senhorio escolhido. */
  podeImportar: boolean;
  onImportar: () => void;
  onCancelar: () => void;
}) {
  const n = plano.novos.length;
  return (
    <div className="space-y-2 rounded-[20px] bg-carta p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p role="status" className="text-[15px] font-medium text-tinta">{resumirPlano(plano)}</p>
        {plano.totalNovos > 0 && <Money value={plano.totalNovos} escala="sm" />}
      </div>
      <Avisos plano={plano} />
      <p className="border-t border-regua pt-3 text-[13px] text-tinta-2">
        Importar grava só os recibos novos e os pagamentos que ainda não existem.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || n === 0 || !podeImportar} onClick={onImportar}>
          {pending ? "A importar…" : `Importar ${contar(n, "recibo", "recibos")}`}
        </Button>
        <Button variant="ghost" onClick={onCancelar} disabled={pending}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
