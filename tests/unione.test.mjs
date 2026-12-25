import test from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module"; import * as mupdf from "mupdf";
const require = createRequire(import.meta.url);
import { cvPronto } from "../src/lib/immagini.js";
import { tratti, allinea, telaUnita, nuovaTela, stendi, sbianca, porta, prodotto, inversa, IDENTITA } from "../src/lib/unione.js";
import { tagliA4, scala } from "../src/lib/misure.js";
const cv = createRequire(import.meta.url)("@techstark/opencv-js"); await cvPronto(cv);
// scontrino inventato, lungo, con righe molto simili fra loro
const scontrino = (righe, altro = 0) => {
  const d = new mupdf.PDFDocument(), r = d.addObject({ Font: { F1: d.addSimpleFont(new mupdf.Font("Courier")) } }), H = righe * 22 + 80;
  let s = ""; for (let i = 0; i < righe; i++) s += `BT /F1 15 Tf 24 ${H - 50 - i * 22} Td (ARTICOLO ${String(((i + altro) * 7919) % 997).padStart(3, "0")}  x${1 + (i % 3)}   ${(((i + altro) * 37) % 90) + 1},${String(((i + altro) * 53) % 100).padStart(2, "0")}) Tj ET `;
  d.insertPage(-1, d.addPage([0, 0, 320, H], 0, r, s));
  const p = d.loadPage(0).toPixmap([3, 0, 0, 3, 0, 0], mupdf.ColorSpace.DeviceRGB, false), w = p.getWidth(), h = p.getHeight(), px = p.getPixels(), o = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) o.set([px[i * 3], px[i * 3 + 1], px[i * 3 + 2], 255], i * 4);
  return { data: o, w, h };
};
// "foto" di un tratto: tavolo scuro attorno, leggera rotazione, scala e prospettiva, rumore e luce diversa
const foto = (doc, cy, { giro = 0, zoom = 1, pende = 0, luce = 1, w = 900, h = 1200 } = {}) => {
  const c = Math.cos(giro) / zoom, s = Math.sin(giro) / zoom, H = prodotto([c, -s, doc.w / 2, s, c, cy, 0, 0, 1], prodotto([1, 0, 0, 0, 1, 0, 0, pende, 1], [1.1, 0, (-w / 2) * 1.1, 0, 1.1, (-h / 2) * 1.1, 0, 0, 1])), d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [u, v] = porta(H, x, y), i = Math.round(u), j = Math.round(v), dentro = i >= 0 && j >= 0 && i < doc.w && j < doc.h, val = (dentro ? doc.data[(j * doc.w + i) * 4] * 0.9 : 60) * luce + (((x * 31 + y * 17) % 7) - 3), k = (y * w + x) * 4;
    d.set([val, val, val, 255], k);
  }
  return { d, w, h, H, t: tratti(cv, d, w, h) };
};
const errore = (R, a, b) => { const vero = prodotto(inversa(b.H), a.H); let m = 0; for (const [x, y] of [[450, 100], [450, 400], [200, 250], [700, 250]]) { const [u, v] = porta(vero, x, y); if (u < 0 || v < 0 || u > b.w || v > b.h) continue; const [p, q] = porta(R.H, x, y); m = Math.max(m, Math.hypot(p - u, q - v)); } return m; };
const doc = scontrino(120);
const F = [foto(doc, 700), foto(doc, 1500, { giro: 0.03, zoom: 1.04, luce: 0.85 }), foto(doc, 2250, { giro: -0.025, pende: 0.00004 }), foto(doc, 3050, { zoom: 0.96 })];
test("allinea tratti consecutivi di uno scontrino", () => { for (let i = 1; i < F.length; i++) { const r = allinea(cv, F[i].t, F[i - 1].t); assert.ok(r?.sicuro, "non combacia " + i); assert.ok(errore(r, F[i], F[i - 1]) < 6, `errore ${errore(r, F[i], F[i - 1])} al pezzo ${i}`); assert.ok(r.dy > 0.2); } });
test("un tratto lontano, senza sovrapposizione, viene rifiutato", () => assert.ok(!allinea(cv, foto(doc, 5200).t, F[0].t)?.sicuro));
test("un altro documento viene rifiutato", () => assert.ok(!allinea(cv, foto(scontrino(60, 400), 800).t, F[3].t)?.sicuro));
test("superficie larga: allinea anche verso destra", () => { const a = foto(doc, 700, { zoom: 2.2 }), sposta = { ...a }; const H = prodotto([1, 0, 180, 0, 1, 0, 0, 0, 1], a.H), d = new Uint8ClampedArray(a.d.length);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const [u, v] = porta(H, x, y), i = Math.round(u), j = Math.round(v), val = i >= 0 && j >= 0 && i < doc.w && j < doc.h ? doc.data[(j * doc.w + i) * 4] * 0.9 : 60; d.set([val, val, val, 255], (y * a.w + x) * 4); }
  Object.assign(sposta, { d, H, t: tratti(cv, d, a.w, a.h) }); const r = allinea(cv, sposta.t, a.t, "destra"); assert.ok(r); assert.ok(r.dx > 0.2); assert.ok(errore(r, sposta, a) < 8, String(errore(r, sposta, a))); });
test("fonde i tratti in un'immagine lunga", () => {
  let H = IDENTITA; const P = F.map((f, i) => { if (i) H = prodotto(H, allinea(cv, f.t, F[i - 1].t).H); return { ...f, H }; });
  const t = telaUnita(P), c = nuovaTela(t.w, t.h); for (const p of P) stendi(c, p.d, p.w, p.h, prodotto(t.M, p.H)); sbianca(c);
  assert.ok(t.h > 2.8 * t.w && t.h < 4 * t.w, `${t.w}x${t.h}`); assert.ok(t.w * t.h <= 13.1e6);
  if (process.env.UNITA) import("node:fs").then((fs) => { const p = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, t.w, t.h], false), o = p.getPixels(); for (let i = 0; i < t.w * t.h; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = c.data[i * 4 + k]; fs.writeFileSync(process.env.UNITA, p.asPNG()); });
});
test("i tagli A4 cadono fra una riga e l'altra", () => {
  const t = tagliA4(doc.data, doc.w, doc.h); assert.ok(t.length > 3);
  for (const y of t.slice(1, -1)) for (let x = 0; x < doc.w; x++) assert.ok(doc.data[(y * doc.w + x) * 4 + 1] >= 160, "taglio dentro una riga a " + y);
  assert.ok(scala(1500, 9000) * 1500 > 1200); assert.equal(scala(2480, 3508), 1);
});
test("due foto in prospettiva di un foglio con testo vero", () => {
  const p = mupdf.Document.openDocument(require("node:fs").readFileSync("samples/pulita.png"), "image/png").loadPage(0).toPixmap([1, 0, 0, 1, 0, 0], mupdf.ColorSpace.DeviceRGB, false), w = p.getWidth(), h = p.getHeight(), px = p.getPixels(), o = new Uint8ClampedArray(w * h * 4), z = 900 / w;
  for (let i = 0; i < w * h; i++) o.set([px[i * 3], px[i * 3 + 1], px[i * 3 + 2], 255], i * 4);
  const F = { data: o, w, h }, a = foto(F, h * 0.3, { zoom: z * 1.1, pende: 0.00005 }), b = foto(F, h * 0.58, { zoom: z * 1.15, giro: 0.04, pende: -0.00004, luce: 0.8 }), r = allinea(cv, b.t, a.t);
  assert.ok(r?.sicuro, JSON.stringify(r)); const vero = prodotto(inversa(a.H), b.H); for (const [x, y] of [[450, 150], [250, 300], [650, 300]]) { const [u, v] = porta(vero, x, y), [s, t] = porta(r.H, x, y); assert.ok(Math.hypot(u - s, v - t) < 8, `scarto ${Math.hypot(u - s, v - t)}`); }
});
