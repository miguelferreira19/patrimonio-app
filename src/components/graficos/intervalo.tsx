// Componente de servidor. O desenho é decorativo: os números vão sempre escritos ao lado.

/** Uma barra do mínimo ao máximo, com o meio marcado. A mesma `escala` em toda a lista. */
export function BarraDeIntervalo({ baixo, meio, alto, escala }: { baixo: number; meio: number; alto: number; escala: number }) {
  const pos = (v: number) => `${escala > 0 ? Math.min(100, (Math.max(0, v) / escala) * 100) : 0}%`;
  return <span aria-hidden className="relative mr-1.5 block h-3">
    <span className="absolute inset-x-0 top-1/2 h-px bg-regua" />
    <span className="barra-cresce absolute top-1/2 h-2 -translate-y-1/2 rounded-[4px] bg-futuro/35"
      style={{ left: pos(baixo), width: `calc(${pos(alto)} - ${pos(baixo)})` }} />
    <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-futuro" style={{ left: pos(meio) }} />
  </span>;
}
