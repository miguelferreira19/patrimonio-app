import type { ContextoDoControlo, Sinal, TipoDeSinal } from "@/lib/controlo";
import { chaveDoInquilino, rotaDoInquilino } from "@/lib/portfolio/inquilinos";
import type { Contract, InsightState, RentUpdate } from "@/lib/types";

export const FILTROS: Array<{ id: string; rotulo: string; tipos: TipoDeSinal[] }> = [
  { id: "por_ver", rotulo: "Por ver", tipos: [] },
  { id: "emissao", rotulo: "Emissão", tipos: ["emissao_tardia", "lote", "data_estranha"] },
  { id: "anulados", rotulo: "Anulados", tipos: ["anulado_sem_substituto", "anulado_reemitido"] },
  { id: "valores", rotulo: "Valores", tipos: ["valor_diferente", "retencao_inconsistente", "mes_saltado"] },
];

export function eEmpresa(c: Pick<Contract, "tenant_nif" | "tenant_name">): boolean {
  return /^[569]/.test(c.tenant_nif?.trim() ?? "") || /\b(?:lda|unipessoal)\b|\bs\s*\.\s*a\s*\./i.test(c.tenant_name);
}

export function contextoDoControlo(
  contratos: Contract[], atualizacoes: RentUpdate[], hoje: string,
): ContextoDoControlo {
  return {
    hoje,
    contratos: contratos.map((c) => ({ ...c, empresa: eEmpresa(c),
      atualizacoes: atualizacoes.filter((a) => a.contract_id === c.id) })),
  };
}

export function listaDeSinais(sinais: Sinal[], marcados: InsightState[], filtro: string) {
  const estados = new Map(marcados.filter((e) => e.kind === "controlo" && e.dismissed_at)
    .map((e) => [e.subject, e.note === "Justificado" ? "Justificado" : "Visto"]));
  const contagens = Object.fromEntries(FILTROS.map((f) => [f.id,
    sinais.filter((s) => f.id === "por_ver" ? !estados.has(s.id) : f.tipos.includes(s.tipo)).length]));
  const ativo = FILTROS.find((f) => f.id === filtro) ?? FILTROS[0];
  return { estados, contagens, ativo: ativo.id,
    visiveis: sinais.filter((s) => ativo.id === "por_ver" ? !estados.has(s.id) : ativo.tipos.includes(s.tipo)) };
}

export function ligacaoDoContrato(numero: string, contratos: Contract[]): string | undefined {
  const c = contratos.find((c) => c.pf_contract_no === numero);
  return c ? rotaDoInquilino(chaveDoInquilino(c)) : undefined;
}


export function sinaisPorVer(sinais: Sinal[], estados: InsightState[]): number {
  return listaDeSinais(sinais, estados, "por_ver").contagens.por_ver;
}

/** Título de cada grupo (singular, plural) e o que os sinais do tipo têm em comum.
 *  `proprio`: o texto de cada sinal diz algo que não está na data, conta, dias ou valor. */
export const TIPOS_DE_SINAL: Record<TipoDeSinal, { um: string; varios: string; comum: string; proprio?: true }> = {
  emissao_tardia: { um: "recibo emitido tarde", varios: "recibos emitidos tarde",
    comum: "O recibo apareceu mais de 10 dias depois do recebimento. Precisão de 3 a 4 dias: as recolhas são à segunda e à quinta." },
  lote: { um: "recolha com vários meses de recibos", varios: "recolhas com vários meses de recibos",
    comum: "Recibos de três ou mais meses apareceram na mesma recolha.", proprio: true },
  anulado_sem_substituto: { um: "recibo anulado sem substituto", varios: "recibos anulados sem substituto",
    comum: "Há meses que voltaram a estar por pagar.", proprio: true },
  anulado_reemitido: { um: "recibo anulado e reemitido", varios: "recibos anulados e reemitidos",
    comum: "Há substituto para todos os meses do recibo anulado." },
  valor_diferente: { um: "recibo com valor diferente da renda", varios: "recibos com valor diferente da renda",
    comum: "O valor do recibo não bate com a renda em vigor.", proprio: true },
  retencao_inconsistente: { um: "contrato com retenção irregular", varios: "contratos com retenção irregular",
    comum: "Há recibos com e sem retenção no mesmo contrato.", proprio: true },
  mes_saltado: { um: "mês sem recibo pelo meio", varios: "meses sem recibo pelo meio",
    comum: "Não há recibo emitido para um mês entre dois meses com recibo." },
  data_estranha: { um: "recibo com data estranha", varios: "recibos com datas estranhas",
    comum: "A data de recebimento não faz sentido.", proprio: true },
  atraso_sem_contacto: { um: "atraso sem contacto", varios: "atrasos sem contacto",
    comum: "Atraso sem contacto registado.", proprio: true },
};

/** Junta os sinais do mesmo inquilino, pela ordem em que aparecem. */
export function porInquilino(sinais: Sinal[]): Map<string, Sinal[]> {
  const mapa = new Map<string, Sinal[]>();
  for (const s of sinais) {
    const nome = s.inquilino || `Contrato ${s.contrato}`;
    mapa.set(nome, [...(mapa.get(nome) ?? []), s]);
  }
  return mapa;
}

function grupo(tipo: TipoDeSinal, doTipo: Sinal[]) {
  const sinais = [...doTipo].sort((a, b) => b.dia.localeCompare(a.dia) || a.id.localeCompare(b.id));
  const dias = sinais.flatMap((s) => s.dias ?? []).sort((a, b) => a - b);
  const meio = Math.floor(dias.length / 2);
  const mediana = !dias.length ? undefined : dias.length % 2 ? dias[meio] : (dias[meio - 1] + dias[meio]) / 2;
  const maximo = dias.at(-1);
  const inquilinos = porInquilino(sinais).size, rotulo = TIPOS_DE_SINAL[tipo];
  return { tipo, sinais, inquilinos, mediana, maximo,
    titulo: `${sinais.length} ${sinais.length === 1 ? rotulo.um : rotulo.varios}`,
    gravidade: Math.max(...sinais.map((s) => s.gravidade)),
    resumo: `${inquilinos} ${inquilinos === 1 ? "inquilino" : "inquilinos"}${maximo === undefined ? "" : `, até ${maximo} dias`}` };
}

/** Uma linha por tipo: primeiro a maior gravidade, depois o maior número de sinais. */
export function agruparSinais(visiveis: Sinal[]) {
  const tipos = [...new Set(visiveis.map((s) => s.tipo))];
  return tipos.map((tipo) => grupo(tipo, visiveis.filter((s) => s.tipo === tipo)))
    .sort((a, b) => b.gravidade - a.gravidade || b.sinais.length - a.sinais.length || a.tipo.localeCompare(b.tipo));
}

export function idsPorVer(sinais: Sinal[], estados: ReadonlyMap<string, string>): string[] {
  return sinais.filter((s) => !estados.has(s.id)).map((s) => s.id);
}

/** A ação aceita 200 de cada vez: parte em blocos e para no primeiro erro. */
export async function marcarEmBlocos(ids: string[], nota: "Visto" | "Justificado",
  marcar: (bloco: string[], nota: "Visto" | "Justificado") => Promise<{ ok: boolean; error?: string }>,
): Promise<{ marcados: number; erro?: string }> {
  for (let i = 0; i < ids.length; i += 200) {
    const r = await marcar(ids.slice(i, i + 200), nota)
      .catch(() => ({ ok: false, error: "Não foi possível guardar. Tenta novamente." }));
    if (!r.ok) return { marcados: i, erro: r.error ?? "Não foi possível guardar. Tenta novamente." };
  }
  return { marcados: ids.length };
}
