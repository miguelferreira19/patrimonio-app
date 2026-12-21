import assert from "node:assert/strict";
import { mapaDeAreas, type Retangulo } from "./mapa";

const perto = (a: number, b: number, msg?: string) => assert.ok(Math.abs(a - b) < 1e-6, msg ?? `${a} != ${b}`);
const sobrepoe = (a: Retangulo, b: Retangulo) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-6 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-6;

for (const [largura, altura] of [[400, 300], [800, 400]]) {
  const valores = [1, 6, 0, 2, 4, 3, -5, 6, 2];
  const total = 24;
  const r = mapaDeAreas(valores, largura, altura);
  assert.equal(r.length, valores.length);
  for (const [i, q] of r.entries()) {
    if (valores[i] <= 0) { assert.deepEqual(q, { x: 0, y: 0, w: 0, h: 0 }); continue; }
    perto(q.w * q.h / 100, (valores[i] / total) * 100, "área proporcional ao valor");
    assert.ok(q.x >= -1e-6 && q.y >= -1e-6 && q.x + q.w <= 100 + 1e-6 && q.y + q.h <= 100 + 1e-6);
    const [w, h] = [(q.w / 100) * largura, (q.h / 100) * altura];
    assert.ok(Math.max(w / h, h / w) < 4, `razão de aspeto ${w}x${h}`);
    for (let j = i + 1; j < r.length; j++) if (valores[j] > 0) assert.ok(!sobrepoe(q, r[j]), `${i} sobre ${j}`);
  }
  perto(r.reduce((t, q) => t + (q.w * q.h) / 100, 0), 100);
}
assert.deepEqual(mapaDeAreas([], 400, 300), []);
assert.deepEqual(mapaDeAreas([0], 400, 300), [{ x: 0, y: 0, w: 0, h: 0 }]);
assert.deepEqual(mapaDeAreas([7], 400, 300), [{ x: 0, y: 0, w: 100, h: 100 }]);
console.log("mapa.check.ts: OK (proporção, sem sobreposição, 100%, aspeto, 0 e 1)");
