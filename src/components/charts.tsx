"use client";

// Gráficos (Recharts exige client component).
//
// V3: este ficheiro tinha uma paleta própria em hex, duplicada light/dark, e um
// `useIsDark()` com matchMedia para escolher entre as duas. Passou a ler os MESMOS tokens
// semânticos do resto da app (`--s-*` em globals.css): o Recharts pinta atributos SVG, e
// `stroke="var(--s-tinta)"` resolve no browser como qualquer outra propriedade CSS. O tema
// deixa de ser decidido em JavaScript, e um gráfico nunca mais pode discordar da página em
// que está.
//
// Corrige também uma violação da regra fundadora: a taxa de cobrança tinha um verde de
// "bom" (#0ca30c). Não há verde de "ok" nesta app — um mês cobrado a 100% é TINTA, calado,
// como o resto do que está confirmado. A cor só entra quando há atenção (âmbar) ou perda
// (vermelho), que é quando quer dizer alguma coisa.
//
// A grelha de fundo saiu: a separação nesta app é por hairline, e uma grelha atrás das
// barras é chrome a competir com os dados. Fica só a linha do zero e a da meta.

import {
  Area,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TooltipProps } from "recharts";
import { fmtEur } from "@/lib/format";
import { useReducedMotion } from "./use-reduced-motion";

/** Os gráficos desenham-se UMA vez, ao montar (420ms, ease-out), e nunca com
 *  reduced-motion. Os dados não mudam depois do mount, por isso não voltam a animar. */
function useAnim() {
  const reduzir = useReducedMotion();
  return reduzir
    ? { isAnimationActive: false as const }
    : { isAnimationActive: true as const, animationDuration: 420, animationEasing: "ease-out" as const };
}

// Os tokens, tal como estão em globals.css. Trocam de par com o tema sozinhos.
const TINTA = "var(--s-tinta)";
const TINTA_3 = "var(--s-tinta-3)";
const REGUA = "var(--s-regua)";
const FUTURO = "var(--s-futuro)";

const EIXO = { fontSize: 12, fill: TINTA_3 } as const;

// Chave em linha (nunca uma caixa) para identificar a série no tooltip: mais leve à
// densidade do tooltip. Tracejada para "esperado", que é referência e não medição.
function SeriesSwatch({ color, dashed }: { color: string; dashed?: boolean }) {
  return (
    <svg width="14" height="8" className="shrink-0" aria-hidden="true">
      <line
        x1="0"
        y1="4"
        x2="14"
        y2="4"
        stroke={color}
        strokeWidth={2}
        strokeDasharray={dashed ? "3 2" : undefined}
        strokeLinecap="round"
      />
    </svg>
  );
}


function Balao({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-regua bg-elevado px-3 py-2 text-xs shadow-sm">
      {children}
    </div>
  );
}

/** O valor do ÚLTIMO ponto de uma linha, escrito ao lado dele. Um rótulo por série, logo
 *  sem risco de sobreposição — ao contrário de etiquetar todos os pontos. */
function EtiquetaFimDeLinha({
  x,
  y,
  value,
  index,
  ultimo,
}: {
  x?: number;
  y?: number;
  value?: number;
  index?: number;
  ultimo?: number;
}) {
  if (index !== ultimo || !value || x === undefined || y === undefined) return null;
  return (
    <text x={x} y={y - 8} textAnchor="end" className="tabular-nums" fontSize={11} fontWeight={600} fill={TINTA}>
      {fmtEur(value)}
    </text>
  );
}

export interface ProjecaoDatum {
  label: string;
  contratado: number;
  esperado: number;
  /** Base da banda (p10) e altura dela (p90 - p10): o Recharts empilha duas áreas para
   *  desenhar um intervalo, porque não tem primitiva de banda. A de baixo é invisível. */
  p10: number;
  banda: number;
}

function ProjecaoTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const v = (k: string) => payload.find((p) => p.dataKey === k)?.value;
  const p10 = v("p10");
  const banda = v("banda");
  return (
    <Balao>
      <p className="mb-1.5 font-medium text-tinta">{label}</p>
      <div className="space-y-1">
        <div className="flex items-center gap-3">
          <SeriesSwatch color={TINTA_3} dashed />
          <span className="flex-1 text-tinta-2">Contratado</span>
          <span className="tabular-nums text-tinta-2">{fmtEur(v("contratado"))}</span>
        </div>
        <div className="flex items-center gap-3">
          <SeriesSwatch color={TINTA} />
          <span className="flex-1 text-tinta-2">Esperado</span>
          <span className="font-medium tabular-nums text-tinta">{fmtEur(v("esperado"))}</span>
        </div>
        {p10 != null && banda != null && (
          <p className="border-t border-regua pt-1 text-tinta-3">
            Entre {fmtEur(p10)} e {fmtEur(p10 + banda)}, com 90% de confiança
          </p>
        )}
      </div>
    </Balao>
  );
}

/**
 * A projeção de receita. A linha cheia é o esperado (renda contratada vezes a
 * probabilidade de cada inquilino pagar, do modelo de risco); a banda em ardósia é o
 * intervalo de credibilidade; o tracejado é o contratado, ou seja, o que entraria se
 * todos pagassem sempre. A distância entre o tracejado e a linha É o risco de crédito,
 * desenhado, e a queda do tracejado ao longo do tempo são os contratos a expirar.
 *
 * Ardósia porque é futuro: a app ainda não sabe. É o mesmo vocabulário de cor da faixa,
 * onde tudo o que está além da fronteira dos dados é ardósia e hachura.
 */
export function ProjecaoChart({ data }: { data: ProjecaoDatum[] }) {
  // O mesmo princípio do gráfico do Hoje (16/10): o número onde interessa, em vez de se
  // seguir a linha até ao eixo. Aqui o que interessa é ONDE a projeção aterra, por isso a
  // etiqueta vai no último ponto — um só rótulo, que nunca se pode sobrepor a outro.
  const ultimo = data.length - 1;
  const anim = useAnim();
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart accessibilityLayer data={data} margin={{ top: 22, right: 16, left: 4, bottom: 0 }}>
        <XAxis dataKey="label" tick={EIXO} axisLine={false} tickLine={false} interval="preserveStartEnd" />
        <YAxis
          tickFormatter={(v: number) => fmtEur(v)}
          tick={EIXO}
          axisLine={false}
          tickLine={false}
          width={72}
        />
        <ReferenceLine y={0} stroke={REGUA} />
        <Area dataKey="p10" stackId="banda" stroke="none" fill="none" {...anim} />
        <Area
          dataKey="banda"
          stackId="banda"
          stroke="none"
          fill={FUTURO}
          fillOpacity={0.18}
          {...anim}
        />
        <Line
          dataKey="contratado"
          {...anim}
          name="Contratado"
          type="monotone"
          stroke={TINTA_3}
          strokeWidth={1.5}
          strokeDasharray="4 3"
          dot={false}
          activeDot={false}
        />
        <Line
          dataKey="esperado"
          {...anim}
          name="Esperado"
          type="monotone"
          stroke={TINTA}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3, fill: TINTA, stroke: "none" }}
        >
          <LabelList dataKey="esperado" content={<EtiquetaFimDeLinha ultimo={ultimo} />} />
        </Line>
        <Tooltip content={<ProjecaoTooltip />} cursor={{ stroke: REGUA }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

