import { Bloco, Figure, Linha, Seccao } from "@/components/kit";
import { EmptyState } from "@/components/ui";
import { fmtNum, nomeProprio } from "@/lib/format";
import type { atrasoDeEmissao } from "@/lib/controlo";
import type { Contract } from "@/lib/types";
import { ligacaoDoContrato } from "./modelo";

type Emissao = ReturnType<typeof atrasoDeEmissao>;
const dias = (n: number) => fmtNum(n, Number.isInteger(n) ? 0 : 1);

export function Contas({ emissao }: { emissao: Emissao }) {
  return <Seccao titulo="Dias até à emissão">
    <div className="space-y-3">{[...emissao.porConta].map(([conta, m]) =>
      <Bloco key={conta} tom="neutro" rotulo={nomeProprio(conta)}
        valor={m.n ? <Figure value={dias(m.mediana)} unit="dias" escala="xl" /> : "Sem medição"}
        legenda={<>{m.n > 0 && `mediana de ${dias(m.mediana)} dias · `}{m.n} recibos medidos · {m.semMedicao} sem medição</>}>
        <span className="mt-2 text-xs text-tinta-2">precisão de 3 a 4 dias</span>
      </Bloco>)}</div>
    {!emissao.porConta.size && <EmptyState>Ainda não há recibos medidos.</EmptyState>}
  </Seccao>;
}

export function PorInquilino({ emissao, contratos }: { emissao: Emissao; contratos: Contract[] }) {
  const linhas = [...emissao.porContrato].filter(([, m]) => m.n > 0)
    .sort((a, b) => b[1].mediana - a[1].mediana || a[0].localeCompare(b[0])).slice(0, 15);
  return <Seccao titulo="Emissão por inquilino" nota="Mediana de dias até à emissão">
    {linhas.length ? <ul className="divide-y divide-regua">{linhas.map(([numero, m]) => {
      const nome = nomeProprio(contratos.find((c) => c.pf_contract_no === numero)?.tenant_name);
      return <li key={numero}><Linha href={ligacaoDoContrato(numero, contratos)} titulo={nome || `Contrato ${numero}`}
        sub={`${m.n} ${m.n === 1 ? "recibo medido" : "recibos medidos"}`}
        valor={<Figure value={dias(m.mediana)} unit="dias" escala="lg" />} /></li>;
    })}</ul> : <EmptyState>Ainda não há contratos com medição.</EmptyState>}
  </Seccao>;
}
