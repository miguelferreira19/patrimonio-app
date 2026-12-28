import type { ReactNode } from "react";
import { Money } from "@/components/kit";
import { fmtDate, fmtNum, fmtPct, monthLabel } from "@/lib/format";
import { normalizarMorada } from "@/lib/portfolio/predios";
import { EXPENSE_CATEGORY_LABEL } from "@/lib/types";
import type { DadosFracao } from "./dados";

type Parte = { titulo: string; linhas: Array<{ chave: string; texto: ReactNode; valor?: ReactNode }> };

function ficha({ property: p, titulares }: DadosFracao): Parte[] {
  const tipologia = [p.typology, p.area_m2 ? `${fmtNum(p.area_m2, 0)} m²` : null].filter(Boolean).join(" · ");
  const morada = normalizarMorada(p.address);
  return [
    { titulo: "Morada", linhas: morada ? [{ chave: "morada", texto: morada }] : [] },
    { titulo: "Tipologia e área", linhas: tipologia ? [{ chave: "tipologia", texto: tipologia }] : [] },
    { titulo: "Titulares", linhas: titulares.map((t) => ({ chave: t.id, texto: `${t.nome} ${fmtPct(t.quota / 100, 0)}` })) },
  ];
}

function historia(d: DadosFracao): Parte[] {
  // Fora das vagas, um período em aberto contradizia o estado do topo.
  const periodos = d.ativo.vazios.filter((g) => d.estado === "vaga" || g.gapEnd !== null);
  return [
    { titulo: "Últimos recibos", linhas: d.recibos.map((r) => ({
      chave: r.id,
      texto: [monthLabel(r.ref_month), r.receipt_number, r.issue_date && `emitido a ${fmtDate(r.issue_date)}`].filter(Boolean).join(" · "),
      valor: <Money value={r.amount} decimals={2} />,
    })) },
    { titulo: "Despesas", linhas: d.despesas.map((e) => ({
      chave: e.id,
      texto: [EXPENSE_CATEGORY_LABEL[e.category], fmtDate(e.expense_date), e.description].filter(Boolean).join(" · "),
      valor: <Money value={e.amount} decimals={2} />,
    })) },
    { titulo: "Períodos sem inquilino", linhas: periodos.map((g) => ({
      chave: g.gapStart,
      texto: `${fmtDate(g.gapStart)} a ${g.gapEnd ? fmtDate(g.gapEnd) : "hoje"} · ${g.days} dias`,
      valor: g.lostRent > 0 && <span>cerca de <Money value={g.lostRent} /> perdidos</span>,
    })) },
    { titulo: "Atualizações de renda", linhas: d.atualizacoes.map((u) => ({
      chave: u.id,
      texto: [fmtDate(u.effective_date), u.reason].filter(Boolean).join(" · "),
      valor: <span><Money value={u.old_rent} decimals={2} /> para <Money value={u.new_rent} decimals={2} /></span>,
    })) },
  ];
}

export function Detalhes({ dados }: { dados: DadosFracao }) {
  const partes = [...ficha(dados), ...historia(dados)].filter((p) => p.linhas.length > 0);
  if (partes.length === 0) return null;
  return <details className="rounded-[20px] bg-carta px-4 py-2 text-sm text-tinta-2">
    <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-tinta">Detalhes</summary>
    <div className="space-y-4 pb-3">
      {partes.map((p) => <section key={p.titulo}>
        <h2 className="font-semibold text-tinta">{p.titulo}</h2>
        <ul className="divide-y divide-regua">
          {p.linhas.map((l) => <li key={l.chave} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
            <span className="min-w-0 [overflow-wrap:anywhere]">{l.texto}</span>
            {l.valor}
          </li>)}
        </ul>
      </section>)}
    </div>
  </details>;
}
