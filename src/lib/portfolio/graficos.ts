// Os contratos dos gráficos interativos. Só dados serializáveis: passam do servidor ao cliente.

/** Um mês de entradas. `semRecibos` é renda contratada de uma fonte parada: não é dívida. */
export interface MesDeEntradas {
  mes: string;
  recebido: number;
  emAtraso: number;
  porReceber: number;
  semRecibos: number;
}

/** tinta = normal; futuro = estimativa ou renda barata; perda = dívida; neutro = sem informação. */
export type TomDaArea = "tinta" | "futuro" | "perda" | "neutro";

export interface Area {
  id: string;
  nome: string;
  /** Decide o tamanho. Áreas com 0 não se desenham. */
  valor: number;
  tom?: TomDaArea;
  /** Frase curta do painel, já formatada ("3 frações · renda 1 200 €"). */
  detalhe?: string;
  href?: string;
}

export interface VistaDeAreas {
  id: string;
  /** Texto da pílula ("Valor", "Renda", "Inquilino"). */
  rotulo: string;
  areas: Area[];
}

export interface Halter {
  id: string;
  nome: string;
  sub?: string;
  href?: string;
  hoje: number;
  mercado: number;
}
