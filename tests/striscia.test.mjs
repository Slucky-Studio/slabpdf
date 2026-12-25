import test from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
import { cvPronto } from "../src/lib/immagini.js"; import { sagoma, striscia, dettagli, nuovoPercorso, segui, chiavi, cuci, LT } from "../src/lib/striscia.js";
const cv = createRequire(import.meta.url)("@techstark/opencv-js"); await cvPronto(cv);
// scontrino inventato con un disegno che si ripete (come il retro dei rotoli) e qualche riga unica, su un tavolo di legno
const PL = 300, PH = 2000, pagina = new Uint8Array(PL * PH).fill(232);
const macchia = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) pagina[y * PL + x] = 40; };
for (let y = 40; y < PH - 60; y += 130) for (let x = 0; x < 3; x++) { macchia(30 + x * 90, y, 50, 9); macchia(30 + x * 90, y + 15, 9, 30); }
let seme = 7; const caso = (n) => (seme = (seme * 48271) % 2147483647) % n;
for (let i = 0; i < 260; i++) macchia(20 + caso(250), 20 + caso(PH - 40), 3 + caso(12), 3 + caso(6));
const foto = (su, storto) => {
  const w = 360, h = 640, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x - 30 - storto * (y - 320), v = y + su, dentro = u >= 0 && u < PL && v >= 0 && v < PH, g = ((x * 13 + y * 7) % 7) - 3, c = dentro ? pagina[(v | 0) * PL + (u | 0)] : 0;
    d.set(dentro ? [c + g, c + g, c + g, 255] : [170 + g, 122 + g, 80 + g, 255], (y * w + x) * 4);
  }
  return { d, w, h };
};
test("scorrimento: i fotogrammi diventano una pagina sola, intera e senza tavolo", async () => {
  const P = nuovoPercorso(), scatti = [];
  for (let i = 0; i <= 130; i++) { const f = foto(-40 + i * 11.5, 0.03 * Math.sin(i / 17)), s = sagoma(cv, f.d, f.w, f.h); assert.ok(s, "carta non vista al " + i); segui(cv, P, dettagli(cv, striscia(cv, f.d, f.w, f.h, s, LT))); scatti.push([f, s]); }
  const r = await cuci(cv, chiavi(P), P.pos, async (n) => { const [f, s] = scatti[n]; return striscia(cv, f.d, f.w, f.h, s, PL); });
  assert.ok(Math.abs(r.h - PH) < PH * 0.03, "alta " + r.h);
  let legno = 0; for (let i = 0; i < r.w * r.h; i++) if (r.data[i * 4] - r.data[i * 4 + 2] > 45) legno++;
  assert.ok(legno / (r.w * r.h) < 0.005, "tavolo rimasto " + legno / (r.w * r.h));
});
