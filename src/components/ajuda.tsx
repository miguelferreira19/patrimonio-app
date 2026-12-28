import Link from "next/link";
import { ESTADO_MES_LABEL, type EstadoMes } from "@/lib/monthcell";
import { Folha } from "./folha";
import { DESTINOS, type DestinoHref } from "./destinos";

// Uma linha por destino, com a pergunta a que responde. Não descreve filtros nem separadores:
// foi isso que envelheceu (n.º 9). O `Record` obriga a mexer aqui quando um destino muda.
const DESCRICAO: Record<DestinoHref, string> = {
  "/": "Quem deve, quanto entra, quanto vale e o que há a fazer.",
  "/rendas": "O estado de cada inquilino. Toca num nome para abrir a ficha, com os meses e as cartas.",
  "/imoveis": "Os prédios e as casas: quanto valem, quanto rendem e quais estão vagas.",
  "/financas": "O que sobra, que rendas podem subir, os impostos e as datas a cumprir.",
  "/mais": "Tarefas, contratos, documentos e cartas, com o que está pendente em cada um.",
};

/** Os estados da app, com o nome que têm em todo o lado. */
const ESTADOS: ReadonlyArray<[Exclude<EstadoMes, "fora">, string]> = [
  ["pago", "Há recibo emitido, ou um pagamento registado."],
  ["atraso", "O mês acabou, já passou o dia 7 do mês seguinte e não há recibo."],
  ["por_esclarecer", "Falta o recibo, mas há meses pagos depois. Não conta como dívida."],
  ["por_receber", "Ainda está dentro do prazo."],
  ["sem_info", "Os recibos deixaram de chegar à app. Não se sabe se foi pago."],
];

export function Ajuda({ admin }: { admin: boolean }) {
  return (
    <Folha rotulo="Ajuda" titulo="Ajuda">
      <ul className="space-y-4 text-sm leading-relaxed">
        {DESTINOS.map((d) => (
          <li key={d.href}>
            <Link href={d.href} className="inline-flex min-h-11 items-center text-base font-semibold underline underline-offset-4">{d.label}</Link>
            <p className="text-tinta-2">{DESCRICAO[d.href]}</p>
          </li>
        ))}
      </ul>
      <section className="mt-6 border-t border-regua pt-5 text-sm leading-relaxed">
        <h3 className="text-base font-semibold">O estado de um mês</h3>
        <dl className="mt-3 space-y-3 text-tinta-2">
          {ESTADOS.map(([estado, texto]) => <div key={estado}>
            <dt className={estado === "atraso" ? "font-semibold text-perda" : "font-semibold text-tinta"}>{ESTADO_MES_LABEL[estado]}</dt>
            <dd>{texto}</dd>
          </div>)}
        </dl>
      </section>
      <p className="mt-6 border-t border-regua pt-4 text-sm leading-relaxed text-tinta-2">
        Para encontrar uma pessoa ou uma casa, usa a pesquisa (Ctrl K no computador).
        {admin && <> O que falta corrigir está em <Link href="/saude" className="font-semibold text-tinta underline underline-offset-4">Saúde dos dados</Link>.</>}
      </p>
    </Folha>
  );
}
