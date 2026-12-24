import test from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
import { cvPronto, trovaFoglio, raddrizza, altoContrasto } from "../src/lib/immagini.js"; import { errori } from "../src/lib/confronto.js";
const cv = createRequire(import.meta.url)("@techstark/opencv-js"); await cvPronto(cv);
// foglio inclinato con ombra diagonale, una parola di blocchetti e un puntino accanto
const W = 900, H = 1200, Q = [[120, 100], [800, 160], [770, 1100], [90, 1040]];
const dentro = (x, y) => Q.every((a, i) => { const b = Q[(i + 1) % 4]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
const img = new Uint8ClampedArray(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, om = 1 - 0.5 * (x / W) * (y / H); let v = dentro(x, y) ? 235 * om : 55; if (y > 600 && y < 622 && x > 300 && x < 480 && x % 20 < 9) v = 40 * om; if (y > 618 && y < 622 && x > 485 && x < 489) v = 45 * om; img.set([v, v, v, 255], o); }
test("trova i quattro angoli del foglio", () => { const p = trovaFoglio(cv, img, W, H); assert.ok(p); p.forEach((a, i) => assert.ok(Math.hypot(a.x - Q[i][0], a.y - Q[i][1]) < 14, JSON.stringify(p))); });
test("alto contrasto: carta bianca anche in ombra, il punto vicino al testo resta", () => {
  const r = raddrizza(cv, img, W, H, Q.map(([x, y]) => ({ x, y }))), g = altoContrasto(cv, r.data, r.width, r.height, 50);
  let neri = 0; for (let y = Math.round(r.height * 0.7); y < r.height * 0.97; y++) for (let x = Math.round(r.width * 0.5); x < r.width * 0.97; x++) if (g[y * r.width + x] < 250) neri++;
  assert.equal(neri, 0, "ombra non rimossa");
  const xs = []; for (let x = 0; x < r.width; x++) { let n = 0; for (let y = Math.round(r.height * 0.4); y < r.height * 0.65; y++) if (g[y * r.width + x] < 120) n++; if (n && x > 20 && x < r.width - 20) xs.push(x); }
  const gruppi = xs.filter((x, i) => i === 0 || x - xs[i - 1] > 2).length; assert.ok(gruppi >= 10, `gruppi trovati: ${gruppi}`);
});
test("il conteggio degli errori OCR vede anche gli spazi", () => { assert.equal(errori("8:30 alle 17", "8:30 alle 17").distanza, 0); assert.equal(errori("S.r.l.", "S .r.l.").distanza, 1); });
