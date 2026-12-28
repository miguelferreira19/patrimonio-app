import type { Folha } from "@/lib/minutas-folha";

// A carta como sai no papel: remetente, menção de registo, destinatário à direita, local e
// data, assunto, referência, saudação, corpo, fecho e assinatura. Sem "use client".
export function FolhaDaCarta({ folha }: { folha: Folha }) {
  return <article aria-label="Texto da minuta"
    className="space-y-5 break-words rounded-[20px] bg-carta p-5 font-serif text-base leading-relaxed print:p-0 print:rounded-none">
    {folha.titulo && <h2 className="text-center font-semibold">{folha.titulo}</h2>}
    {folha.remetente.length > 0 && <div className="whitespace-pre-line">{folha.remetente.join("\n")}</div>}
    {folha.mencao && <div className="font-semibold">{folha.mencao}</div>}
    {folha.destinatario.length > 0 &&
      <div className="whitespace-pre-line sm:ml-[45%]">{folha.destinatario.join("\n")}</div>}
    {folha.abertura !== null && <div>{folha.localData}</div>}
    {folha.assunto && <p><span className="font-semibold">Assunto:</span> {folha.assunto}</p>}
    {folha.referencia && <p><span className="font-semibold">Referência:</span> {folha.referencia}</p>}
    {folha.abertura && <p>{folha.abertura}</p>}
    <div className="space-y-4 text-justify">{folha.corpo.map((p, i) => <p key={i}>{p}</p>)}</div>
    {folha.fecho && <p>{folha.fecho}</p>}
    {folha.abertura === null && <div>{folha.localData}</div>}
    <footer className="space-y-6">{folha.assinaturas.map((a) =>
      <div key={a.legenda} className="pt-8">
        <div className="mb-1 h-px w-64 max-w-full bg-tinta" />
        <div>{a.legenda}</div>
        {a.nomes.length > 0 && <div className="whitespace-pre-line">{a.nomes.join("\n")}</div>}
      </div>)}</footer>
  </article>;
}
