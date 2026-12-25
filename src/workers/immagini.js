import { servi } from "../lib/rpc.js";
import { cvPronto, trovaFoglio, raddrizza, altoContrasto, grigioInRgba, filtra } from "../lib/immagini.js";
let cv, dritta;
const ms = () => performance.now();
const daBitmap = (b, massimo = Infinity) => {
  const k = Math.min(1, massimo / Math.max(b.width, b.height)), w = Math.round(b.width * k), h = Math.round(b.height * k);
  const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(b, 0, 0, w, h); b.close(); const d = x.getImageData(0, 0, w, h); c.width = c.height = 0; return d;
};
const raddrizzaIntera = (d) => { const k = Math.min(1, 3508 / Math.max(d.width, d.height)); return k === 1 ? { data: d.data, width: d.width, height: d.height } : raddrizza(cv, d.data, d.width, d.height, [{ x: 0, y: 0 }, { x: d.width, y: 0 }, { x: d.width, y: d.height }, { x: 0, y: d.height }]); };
const inBitmap = async (data, w, h) => createImageBitmap(new ImageData(data, w, h));
servi({
  async carica() {
    const t = ms(); self.module = undefined; importScripts("../vendor/opencv.js");
    cv = typeof self.cv === "function" ? self.cv() : self.cv; await cvPronto(cv); return { ms: ms() - t };
  },
  bordi(b) { const w = b.width, h = b.height; const d = daBitmap(b); const t = ms(); const p = trovaFoglio(cv, d.data, w, h, 400); return { punti: p, ms: ms() - t }; },
  async scansiona(b, forza, tutto) {
    const W = b.width, H = b.height, t0 = ms(), d = daBitmap(b), t1 = ms();
    let p = trovaFoglio(cv, d.data, W, H); const trovato = !!p;
    p ||= [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
    const t2 = ms(); dritta = raddrizza(cv, d.data, W, H, p); const t3 = ms();
    const r = { trovato, punti: p, w: dritta.width, h: dritta.height, msLettura: t1 - t0, msBordi: t2 - t1, msRaddrizza: t3 - t2 };
    const g = altoContrasto(cv, dritta.data, dritta.width, dritta.height, forza); r.msFiltro = ms() - t3;
    r.colore = await inBitmap(dritta.data, dritta.width, dritta.height);
    r.bn = await inBitmap(grigioInRgba(g), dritta.width, dritta.height);
    r.__trasferisci = [r.colore, r.bn]; if (!tutto) dritta = null; return r;
  },
  /** Scatto dell'app: trova il foglio, lo raddrizza e lo restituisce come JPEG. */
  async prendi(b) {
    const W = b.width, H = b.height, d = daBitmap(b), p = trovaFoglio(cv, d.data, W, H), r = p ? raddrizza(cv, d.data, W, H, p) : raddrizzaIntera(d), c = new OffscreenCanvas(r.width, r.height);
    c.getContext("2d").putImageData(new ImageData(r.data, r.width, r.height), 0, 0); const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.93 }); c.width = c.height = 0; return { blob, trovato: !!p };
  },
  async applica(b, nome, forza) { const d = daBitmap(b, 3508), o = await inBitmap(filtra(cv, d.data, d.width, d.height, nome, forza), d.width, d.height); return { b: o, __trasferisci: [o] }; },
  async filtra(forza) {
    const t = ms(), g = altoContrasto(cv, dritta.data, dritta.width, dritta.height, forza), m = ms() - t;
    const bn = await inBitmap(grigioInRgba(g), dritta.width, dritta.height); return { bn, ms: m, __trasferisci: [bn] };
  },
});
