"use client";
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { Money } from "@/components/kit/money";
import { cn } from "@/lib/cn";
import { fmtEur, fmtPct } from "@/lib/format";
import type { Area, TomDaArea, VistaDeAreas } from "@/lib/portfolio/graficos";
import { mapaDeAreas } from "@/lib/portfolio/mapa";

const TOM: Record<TomDaArea, { fundo: string; anel: string }> = {
  tinta: { fundo: "bg-tinta text-papel", anel: "outline-papel" },
  futuro: { fundo: "bg-futuro text-papel", anel: "outline-papel" },
  perda: { fundo: "bg-perda text-papel", anel: "outline-papel" },
  neutro: { fundo: "border border-dashed border-tinta-3 bg-carta text-tinta", anel: "outline-tinta" },
};
type Formato = { classe: string; largura: number; altura: number; minimo: number };
// Larguras de referência (px) para decidir se o texto cabe: a menor de cada intervalo. `minimo` é o
// lado mais pequeno de uma caixa: 44 px de dedo no telemóvel, mais os 2 px de intervalo.
const LARGO = { classe: "hidden aspect-[2/1] sm:block", largura: 560, altura: 280, minimo: 24 };
const PAGINA: Formato[] = [{ classe: "aspect-[4/5] sm:hidden", largura: 343, altura: 429, minimo: 46 }, LARGO];
const COLUNA: Formato[] = [{ classe: "aspect-[4/3] sm:hidden lg:block", largura: 343, altura: 257, minimo: 24 },
  { ...LARGO, classe: `${LARGO.classe} lg:hidden` }];
const OUTROS = "__outros";
const soma = (areas: Area[]) => areas.reduce((t, a) => t + a.valor, 0);
const pct = (parte: number, total: number) => fmtPct(parte / total, parte / total < 0.01 ? 1 : 0);

/** Os índices das caixas com um lado abaixo do mínimo do formato. */
function estreitas(pesos: number[], f: Formato): number[] {
  const caixas = mapaDeAreas(pesos, f.largura, f.altura);
  return pesos.flatMap((_, i) =>
    Math.min((caixas[i].w / 100) * f.largura, (caixas[i].h / 100) * f.altura) < f.minimo ? [i] : []);
}

/** Áreas a desenhar. As que davam tiras de poucos píxeis viram "Outros (n)". `pesos` é o
 *  tamanho desenhado: igual ao valor, salvo no que ainda assim ficaria estreito demais para tocar. */
function agrupar(todas: Area[], formato: Formato): { areas: Area[]; pesos: number[] } {
  const areas = todas.filter((a) => a.valor > 0).sort((a, b) => b.valor - a.valor);
  const juntas: Area[] = [];
  const comOutros = () => [...areas.map((a) => a.valor), ...(juntas.length ? [soma(juntas)] : [])];
  // A maior (índice 0) nunca entra, e "Outros" junta sempre pelo menos duas.
  while (areas.length > (juntas.length ? 1 : 2)) {
    const sair = estreitas(comOutros(), formato).filter((i) => i > 0 && i < areas.length);
    if (!sair.length) break;
    for (const i of sair.reverse()) juntas.push(...areas.splice(i, 1));
    while (juntas.length < 2) juntas.push(areas.pop()!);
  }
  const pesos = comOutros();
  // O que sobra estreito (quase sempre o próprio "Outros") cresce no desenho, sem engolir áreas grandes.
  for (let volta = 0, ruins = estreitas(pesos, formato); volta < 40 && ruins.length; volta++, ruins = estreitas(pesos, formato)) {
    for (const i of ruins) pesos[i] *= 1.25;
  }
  if (!juntas.length) return { areas, pesos };
  const outros: Area = {
    id: `${OUTROS}${juntas.length}`, nome: `Outros (${juntas.length})`, valor: soma(juntas), tom: "neutro",
    detalhe: `São ${juntas.length}, pequenas demais para o mapa.`,
  };
  return { areas: [...areas, outros], pesos };
}

/** O que cabe escrito numa caixa de w por h píxeis: nome e percentagem, só percentagem, ou nada. */
function Texto({ nome, parte, w, h }: { nome: string; parte: string; w: number; h: number }) {
  if (w < 32 || h < 18) return null;
  const comNome = w >= 64 && h >= 40;
  return (
    <span aria-hidden className={cn("absolute inset-0 flex flex-col justify-center overflow-hidden text-xs leading-tight", w >= 64 ? "px-2.5" : "items-center")}>
      {comNome && <span className="truncate font-semibold sm:text-sm">{nome}</span>}
      <span className="tabular-nums">{parte}</span>
    </span>
  );
}

function Mapa({ areas, pesos, formato, escolhida, escolher, sufixo }: {
  areas: Area[]; pesos: number[]; formato: Formato; escolhida: string;
  escolher: (id: string) => void; sufixo?: string;
}) {
  const { largura, altura } = formato;
  const caixas = mapaDeAreas(pesos, largura, altura);
  const total = soma(areas);
  return (
    <div className={cn("relative w-full", formato.classe)}>
      {areas.map((a, i) => {
        const c = caixas[i];
        const [w, h] = [(c.w / 100) * largura, (c.h / 100) * altura];
        const tom = TOM[a.tom ?? "tinta"];
        const texto = `${a.nome}: ${fmtEur(a.valor)}${sufixo ? ` ${sufixo}` : ""}, ${pct(a.valor, total)}`;
        return (
          <button key={a.id} type="button" title={texto} aria-label={texto} aria-pressed={a.id === escolhida}
            onClick={() => escolher(a.id)}
            className={cn("celula-in absolute cursor-pointer overflow-hidden rounded-[6px] text-left focus-visible:z-10", tom.fundo)}
            style={{ left: `calc(${c.x}% + 1px)`, top: `calc(${c.y}% + 1px)`,
              width: `max(calc(${c.w}% - 2px), 2px)`, height: `max(calc(${c.h}% - 2px), 2px)`, "--c": i } as CSSProperties}>
            {a.id === escolhida && (
              <span aria-hidden className={cn("pointer-events-none absolute inset-0 rounded-[6px] outline-3 -outline-offset-[5px]", tom.anel)} />
            )}
            <Texto nome={a.nome} parte={pct(a.valor, total)} w={w} h={h} />
          </button>
        );
      })}
    </div>
  );
}

function Painel({ area, total, sufixo, seSair }: { area: Area; total: number; sufixo?: string; seSair: boolean }) {
  const extra = seSair ? null : [`${pct(area.valor, total)} do total`, area.detalhe].filter(Boolean).join(" · ");
  return (
    <div aria-live="polite" className={cn("flex items-start gap-3 rounded-[20px] bg-carta p-4", seSair ? "min-h-36" : "min-h-28 sm:min-h-20")}>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-display text-lg font-bold">{area.nome}</span>
          {!seSair && (
            <span><Money value={area.valor} escala="xl" />{sufixo && <span className="text-[13px] text-tinta-2"> {sufixo}</span>}</span>
          )}
        </p>
        {seSair ? (
          <>
            <p className="mt-1 font-display text-xl font-bold leading-tight">
              {area.id.startsWith(OUTROS) ? "Se perderes estas rendas" : "Se perderes esta renda"}: menos {fmtEur(area.valor)} por mês
            </p>
            <p className="mt-1 text-[13px] text-tinta-2">{pct(area.valor, total)} de tudo o que entra</p>
            {area.detalhe && <p className="text-[13px] text-tinta-2">{area.detalhe}</p>}
          </>
        ) : (
          <p className="mt-1 text-[13px] text-tinta-2">{extra}</p>
        )}
      </div>
      {area.href && (
        <Link href={area.href} aria-label={`Ver ${area.nome}`}
          className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-tinta px-4 text-[15px] font-semibold text-papel">Ver</Link>
      )}
    </div>
  );
}

export function MapaDeAreas({ vistas, sufixo, legenda, seSair, emColuna }: {
  vistas: VistaDeAreas[];
  /** Unidade a seguir ao valor, por exemplo "por mês". */
  sufixo?: string;
  legenda?: Array<{ tom: "tinta" | "futuro" | "perda" | "neutro"; texto: string }>;
  /** Painel com "Se perderes esta renda" em vez de só o valor. */
  seSair?: boolean;
  /** O mapa ocupa meia página no computador: usa aí o formato do telemóvel. */
  emColuna?: boolean;
}) {
  const [vistaId, setVistaId] = useState<string | null>(null);
  const [areaId, setAreaId] = useState<string | null>(null);
  const comDados = vistas.filter((v) => v.areas.some((a) => a.valor > 0));
  if (!comDados.length) return null;
  const vista = comDados.find((v) => v.id === vistaId) ?? comDados[0];
  const mapas = (emColuna ? COLUNA : PAGINA).map((formato) => ({ formato, ...agrupar(vista.areas, formato) }));
  // A primeira é a maior: `agrupar` ordena e "Outros" vai no fim.
  const escolhida = mapas.flatMap((m) => m.areas).find((a) => a.id === areaId) ?? mapas[0].areas[0];

  return (
    <div className="space-y-3">
      {comDados.length > 1 && (
        <div role="group" aria-label="Ver por" className="sem-barra flex gap-2 overflow-x-auto py-1">
          {comDados.map((v) => (
            <button key={v.id} type="button" aria-pressed={v.id === vista.id}
              onClick={() => { setVistaId(v.id); setAreaId(null); }}
              className={cn("inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-full px-4 text-[15px] font-semibold",
                v.id === vista.id ? "bg-tinta text-papel" : "bg-carta text-tinta")}>
              {v.rotulo}
            </button>
          ))}
        </div>
      )}
      <Painel area={escolhida} total={soma(mapas[0].areas)} sufixo={sufixo} seSair={!!seSair} />
      <div key={vista.id}>
        {mapas.map((m) => (
          <Mapa key={m.formato.largura} {...m} escolhida={escolhida.id} escolher={setAreaId} sufixo={sufixo} />
        ))}
      </div>
      {legenda && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {legenda.map((l) => (
            <li key={l.texto} className="flex items-center gap-2 text-xs text-tinta-2">
              <span aria-hidden className={cn("size-3 rounded-[3px]", TOM[l.tom].fundo)} />{l.texto}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
