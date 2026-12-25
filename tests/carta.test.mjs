import test from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
import { cvPronto } from "../src/lib/immagini.js"; import { cartaChiara } from "../src/lib/carta.js";
const cv = createRequire(import.meta.url)("@techstark/opencv-js"); await cvPronto(cv);
// scontrino inventato: carta chiara con righe scure, un po' storto, su un piano
const scena = (piano, giro = 0.05, w = 900, h = 1600) => {
  const d = new Uint8ClampedArray(w * h * 4), c = Math.cos(giro), s = Math.sin(giro), angoli = [[-170, -650], [170, -650], [170, 650], [-170, 650]].map(([x, y]) => ({ x: w / 2 + x * c - y * s, y: h / 2 + x * s + y * c }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - w / 2, dy = y - h / 2, u = dx * c + dy * s, v = -dx * s + dy * c, dentro = Math.abs(u) <= 170 && Math.abs(v) <= 650, riga = dentro && Math.abs(u) < 140 && ((v + 2000) % 34) < 10 && ((u + 500) % 23) < 15, g = ((x * 13 + y * 7) % 9) - 4;
    d.set([...(dentro ? (riga ? [40, 40, 45] : [232, 230, 226]) : piano).map((z) => z + g), 255], (y * w + x) * 4);
  }
  return { d, w, h, angoli };
};
const vicini = (q, a) => q.every((p, i) => Math.hypot(p.x - a[i].x, p.y - a[i].y) < 18);
for (const [nome, piano] of [["scuro", [55, 50, 46]], ["di legno", [176, 128, 82]], ["beige", [190, 172, 145]]]) test(`trova lo scontrino sul tavolo ${nome}`, () => {
  const s = scena(piano), q = cartaChiara(cv, s.d, s.w, s.h); assert.ok(q, "niente"); assert.ok(vicini(q, s.angoli), JSON.stringify(q));
});
test("piano bianco come la carta: non inventa un ritaglio", () => { const s = scena([228, 226, 222]); assert.equal(cartaChiara(cv, s.d, s.w, s.h), null); });
