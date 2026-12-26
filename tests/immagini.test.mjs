import test from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
import { cvPronto, quadrilateri, raddrizza, altoContrasto } from "../src/lib/immagini.js"; import { errori } from "../src/lib/confronto.js";
import { cercaFoglio, vediFoglio, proporzione, impronta, ricorda } from "../src/lib/foglio.js"; import { creaRete } from "../src/lib/rete-foglio.js"; import { readFileSync } from "node:fs";
const rete = creaRete(new Uint8Array(readFileSync("node_modules/scanic-ml/dist/doccornernet_lean.bin")));
const cv = createRequire(import.meta.url)("@techstark/opencv-js"); await cvPronto(cv);
// foglio inclinato con ombra diagonale, una parola di blocchetti e un puntino accanto
const W = 900, H = 1200, Q = [[120, 100], [800, 160], [770, 1100], [90, 1040]];
const dentro = (x, y) => Q.every((a, i) => { const b = Q[(i + 1) % 4]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
const img = new Uint8ClampedArray(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, om = 1 - 0.5 * (x / W) * (y / H); let v = dentro(x, y) ? 235 * om : 55; if (y > 600 && y < 622 && x > 300 && x < 480 && x % 20 < 9) v = 40 * om; if (y > 618 && y < 622 && x > 485 && x < 489) v = 45 * om; img.set([v, v, v, 255], o); }
const vicini = (p, Q, t) => p.forEach((a, i) => assert.ok(Math.hypot(a.x - Q[i][0], a.y - Q[i][1]) < t, JSON.stringify(p)));
test("trova i quattro angoli del foglio", async () => { const r = await cercaFoglio(img, W, H, rete, null, quadrilateri(cv, img, W, H)); assert.ok(r); vicini(r.punti, Q, 8); vicini((await vediFoglio(img, W, H, rete)).punti, Q, 12); });
test("un tavolo con bordi netti attorno non inganna: prende il foglio, non il tavolo", async () => {
  const w = 480, h = 640, F = [[130, 150], [350, 140], [370, 470], [110, 480]], T = [[20, 60], [460, 40], [470, 600], [10, 610]], d = new Uint8ClampedArray(w * h * 4), in_ = (P, x, y) => P.every((a, i) => { const b = P[(i + 1) % 4]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const g = ((x * 7 + y * 13) % 11) - 5; let c = in_(F, x, y) ? [232, 230, 226] : in_(T, x, y) ? [150, 104, 66] : [40, 42, 46]; if (in_(F, x, y) && y > 190 && y < 440 && x > 160 && x < 320 && y % 14 < 4 && x % 9 < 6) c = [60, 60, 66]; d.set([c[0] + g, c[1] + g, c[2] + g, 255], (y * w + x) * 4); }
  const r = await cercaFoglio(d, w, h, rete, null, quadrilateri(cv, d, w, h)); vicini(r.punti, F, 5); vicini((await vediFoglio(d, w, h, rete)).punti, F, 6);
});
test("lo scatto resta sul rettangolo mostrato in anteprima", async () => { const g = [[200, 300], [500, 300], [500, 700], [200, 700]].map(([x, y]) => ({ x, y })), r = await cercaFoglio(img, W, H, rete, g, quadrilateri(cv, img, W, H)); r.punti.forEach((p, i) => assert.ok(Math.hypot(p.x - g[i].x, p.y - g[i].y) < 0.08 * Math.hypot(W, H))); });
test("il foglio inclinato ritrova le proporzioni A4", () => {
  const f = 640 * 0.74, a = 0.6, P = [[-1, -Math.SQRT2], [1, -Math.SQRT2], [1, Math.SQRT2], [-1, Math.SQRT2]].map(([x, y]) => { const z = 5 + y * Math.sin(a); return { x: 240 + (f * x) / z, y: 320 + (f * y * Math.cos(a)) / z }; }); assert.ok(Math.abs(proporzione(P, 480, 640) - Math.SQRT2) < 1e-6);
});
test("alto contrasto: carta bianca anche in ombra, il punto vicino al testo resta", () => {
  const r = raddrizza(cv, img, W, H, Q.map(([x, y]) => ({ x, y }))), g = altoContrasto(cv, r.data, r.width, r.height, 50);
  let neri = 0; for (let y = Math.round(r.height * 0.7); y < r.height * 0.97; y++) for (let x = Math.round(r.width * 0.5); x < r.width * 0.97; x++) if (g[y * r.width + x] < 250) neri++;
  assert.equal(neri, 0, "ombra non rimossa");
  const xs = []; for (let x = 0; x < r.width; x++) { let n = 0; for (let y = Math.round(r.height * 0.4); y < r.height * 0.65; y++) if (g[y * r.width + x] < 120) n++; if (n && x > 20 && x < r.width - 20) xs.push(x); }
  const gruppi = xs.filter((x, i) => i === 0 || x - xs[i - 1] > 2).length; assert.ok(gruppi >= 10, `gruppi trovati: ${gruppi}`);
});
test("il conteggio degli errori OCR vede anche gli spazi", () => { assert.equal(errori("8:30 alle 17", "8:30 alle 17").distanza, 0); assert.equal(errori("S.r.l.", "S .r.l.").distanza, 1); });

test("scatto automatico: riconosce un foglio nuovo nello stesso posto, non riprende lo stesso", () => {
  const W = 320, H = 400, P = [{ x: 40, y: 30 }, { x: 280, y: 36 }, { x: 276, y: 370 }, { x: 44, y: 364 }];
  const foglio = (seme, luce, dx = 0, dy = 0) => { let s = seme; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, d = new Uint8ClampedArray(W * H * 4).fill(60), righe = Array.from({ length: 22 }, () => Array.from({ length: 30 }, () => r() < 0.6)); let z = 7; const q = () => (z = (z * 16807) % 2147483647) / 2147483647; for (let y = 24; y < 378; y++) for (let x = 34; x < 288; x++) { const n = Math.floor((y - 44 - dy) / 14), scura = seme && x > 60 && x < 260 && n >= 0 && n < 22 && (y - 44 - dy) % 14 < 6 && righe[n][Math.floor((x - 50 - dx + 30) / 9) % 30], v = (scura ? 90 : 225) * luce + q() * 8; d.fill(v, (y * W + x) * 4, (y * W + x) * 4 + 3); } return d; };
  const I = (s, l, dx, dy) => impronta(foglio(s, l, dx, dy), W, H, P), m = ricorda(I(5, 1));
  for (const [l, dx, dy] of [[1, 1, 0], [0.9, 0, 1], [0.8, 1, 1], [1, 0, 0], [0.85, 1, 1], [0.95, 1, 1]]) assert.equal(m.nuovo(I(5, l, dx, dy)), false, "riprende lo stesso foglio");
  assert.equal(m.nuovo(I(99, 1)), false); assert.equal(m.nuovo(I(99, 0.9, 1)), true, "non vede il foglio nuovo");
  const b = ricorda(I(0, 1)); for (let i = 0; i < 6; i++) assert.equal(b.nuovo(I(0, 0.9)), false); b.uscito(); assert.equal(b.nuovo(I(0, 1)), true, "un secondo foglio bianco, dopo aver tolto il primo, va preso");
});
