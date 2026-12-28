import { getSnapshotComRaw, getSnapshotLeve } from "./index";
import { carregarAno } from "./ano";
import { calendarioDaCarteira } from "./calendario";

export async function carregarCalendario() {
  const { raw, snap } = await getSnapshotComRaw();
  return { hoje: snap.hoje, prazos: calendarioDaCarteira(snap, raw) };
}

/** O ecrã dos Impostos: o ano fiscal e a carteira de hoje (contratos por esclarecer). */
export async function carregarImpostos(anoPedido: number) {
  const [dados, snap] = await Promise.all([carregarAno(anoPedido), getSnapshotLeve()]);
  return { dados, snap };
}
