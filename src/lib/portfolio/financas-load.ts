import { getSnapshotComRaw } from "./index";
import { carregarAno } from "./ano";
import { calendarioDaCarteira } from "./calendario";
import { despesasEmFalta, poupancaPorContrato, resumoDaPoupanca } from "./poupanca";

export async function carregarCalendario() {
  const { raw, snap } = await getSnapshotComRaw();
  return { hoje: snap.hoje, prazos: calendarioDaCarteira(snap, raw) };
}

export async function carregarPoupanca() {
  const { snap, raw } = await getSnapshotComRaw();
  const ano = Number(snap.hoje.slice(0, 4)) - 1;
  const dados = await carregarAno(ano);
  const linhas = poupancaPorContrato(dados.porSenhorio).sort((a, b) =>
    Number(a.falta !== null) - Number(b.falta !== null) || b.eurosPorAno - a.eurosPorAno);
  return {
    ano, linhas, resumo: resumoDaPoupanca(linhas), porSenhorio: dados.porSenhorio,
    propriedades: raw.properties,
    despesas: despesasEmFalta(raw.expenses, snap.correntes.map((a) => a.property.id), ano),
  };
}
