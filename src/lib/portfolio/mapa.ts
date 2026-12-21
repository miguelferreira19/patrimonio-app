// Mapa de áreas "squarified": retângulos proporcionais aos valores e o mais quadrados possível.
export interface Retangulo { x: number; y: number; w: number; h: number }

interface Item { i: number; area: number }

/** Pior razão de aspeto de uma fila encostada a um lado de comprimento `lado`. */
function pior(fila: Item[], lado: number): number {
  const soma = fila.reduce((t, f) => t + f.area, 0);
  const areas = fila.map((f) => f.area);
  return Math.max(
    (lado * lado * Math.max(...areas)) / (soma * soma),
    (soma * soma) / (lado * lado * Math.min(...areas)),
  );
}

/** Coloca a fila no lado mais curto do espaço livre e devolve o que sobra. */
function colocar(fila: Item[], livre: Retangulo, saida: Retangulo[]): Retangulo {
  const soma = fila.reduce((t, f) => t + f.area, 0);
  const emColuna = livre.w >= livre.h;
  const espessura = soma / (emColuna ? livre.h : livre.w);
  let pos = emColuna ? livre.y : livre.x;
  for (const f of fila) {
    const comprimento = f.area / espessura;
    saida[f.i] = emColuna
      ? { x: livre.x, y: pos, w: espessura, h: comprimento }
      : { x: pos, y: livre.y, w: comprimento, h: espessura };
    pos += comprimento;
  }
  return emColuna
    ? { ...livre, x: livre.x + espessura, w: livre.w - espessura }
    : { ...livre, y: livre.y + espessura, h: livre.h - espessura };
}

/** Retângulos em percentagem (0 a 100), pela ordem da entrada. Valores <= 0 ficam a zeros. */
export function mapaDeAreas(valores: number[], largura: number, altura: number): Retangulo[] {
  const saida: Retangulo[] = valores.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
  const total = valores.reduce((t, v) => t + (v > 0 ? v : 0), 0);
  const itens = valores
    .flatMap((v, i) => (v > 0 ? [{ i, area: (v / total) * largura * altura }] : []))
    .sort((a, b) => b.area - a.area);
  let livre: Retangulo = { x: 0, y: 0, w: largura, h: altura };
  let fila: Item[] = [];
  for (const item of itens) {
    const lado = Math.min(livre.w, livre.h);
    if (fila.length && pior([...fila, item], lado) > pior(fila, lado)) {
      livre = colocar(fila, livre, saida);
      fila = [];
    }
    fila.push(item);
  }
  if (fila.length) colocar(fila, livre, saida);
  return saida.map((r) => ({
    x: (r.x / largura) * 100, y: (r.y / altura) * 100, w: (r.w / largura) * 100, h: (r.h / altura) * 100,
  }));
}
