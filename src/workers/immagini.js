import { servi } from "../lib/rpc.js";
import { cvPronto, quadrilateri, raddrizza, altoContrasto, grigioInRgba, filtra } from "../lib/immagini.js";
import { cercaFoglio, vediFoglio, proporzione } from "../lib/foglio.js";
import { creaRete } from "../lib/rete-foglio.js";
let cv, dritta, rete;
const ms = () => performance.now();
const daBitmap = (b, massimo = Infinity) => {
  const k = Math.min(1, massimo / Math.max(b.width, b.height)), w = Math.round(b.width * k), h = Math.round(b.height * k);
  const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(b, 0, 0, w, h); b.close(); const d = x.getImageData(0, 0, w, h); c.width = c.height = 0; return d;
};
const raddrizzaIntera = (d) => { const k = Math.min(1, 3508 / Math.max(d.width, d.height)); return k === 1 ? { data: d.data, width: d.width, height: d.height } : raddrizza(cv, d.data, d.width, d.height, [{ x: 0, y: 0 }, { x: d.width, y: 0 }, { x: d.width, y: d.height }, { x: 0, y: d.height }]); };
const inBitmap = async (data, w, h) => createImageBitmap(new ImageData(data, w, h));
const INTERA = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
/** Copia ridotta per la ricerca dei bordi. */
const piccola = (d) => { const k = Math.min(1, 720 / Math.max(d.width, d.height)), a = cv.matFromImageData(d), o = new cv.Mat(), w = Math.round(d.width * k), h = Math.round(d.height * k); cv.resize(a, o, new cv.Size(w, h), 0, 0, cv.INTER_AREA); const r = { data: new Uint8ClampedArray(o.data), width: w, height: h }; a.delete(); o.delete(); return r; };
/** Bordi in frazioni 0..1, oppure null. */
async function cerca(d, guida) { const { width: w, height: h } = d, r = await cercaFoglio(d.data, w, h, rete, guida && guida.map((q) => ({ x: q.x * w, y: q.y * h })), quadrilateri(cv, d.data, w, h)); return r && r.punti.map((q) => ({ x: q.x / w, y: q.y / h })); }
async function taglia(d, p) {
  const { width: W, height: H } = d, q = p.map((z) => ({ x: z.x * W, y: z.y * H })), tutta = q.every((z, i) => Math.hypot(z.x - INTERA[i].x * W, z.y - INTERA[i].y * H) < 2), r = tutta ? raddrizzaIntera(d) : raddrizza(cv, d.data, W, H, q, 3508, proporzione(q, W, H)), c = new OffscreenCanvas(r.width, r.height);
  c.getContext("2d").putImageData(new ImageData(r.data, r.width, r.height), 0, 0); const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.93 }); c.width = c.height = 0; return blob;
}
servi({
  async carica() {
    const t = ms(); self.module = undefined; importScripts("../vendor/opencv.js");
    cv = typeof self.cv === "function" ? self.cv() : self.cv; await cvPronto(cv);
    const r = await fetch("../vendor/foglio.bin"); if (!r.ok) throw new Error("manca il modello dei bordi"); rete = creaRete(new Uint8Array(await r.arrayBuffer())); return { ms: ms() - t };
  },
  async bordi(b, prec) { const w = b.width, h = b.height, d = daBitmap(b), t = ms(), r = await vediFoglio(d.data, w, h, rete, prec); return { punti: r && r.punti, forza: r ? r.forza : 0, ms: ms() - t }; },
  async scansiona(b, forza, tutto) {
    const W = b.width, H = b.height, t0 = ms(), d = daBitmap(b), t1 = ms();
    let p = await cerca(piccola(d)); if (p) p = p.map((q) => ({ x: q.x * W, y: q.y * H })); const trovato = !!p;
    p ||= [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
    const t2 = ms(); dritta = raddrizza(cv, d.data, W, H, p); const t3 = ms();
    const r = { trovato, punti: p, w: dritta.width, h: dritta.height, msLettura: t1 - t0, msBordi: t2 - t1, msRaddrizza: t3 - t2 };
    const g = altoContrasto(cv, dritta.data, dritta.width, dritta.height, forza); r.msFiltro = ms() - t3;
    r.colore = await inBitmap(dritta.data, dritta.width, dritta.height);
    r.bn = await inBitmap(grigioInRgba(g), dritta.width, dritta.height);
    r.__trasferisci = [r.colore, r.bn]; if (!tutto) dritta = null; return r;
  },
  /** Scatto dell'app. `guida`: rettangolo dell'anteprima (0..1). Tiene anche la foto intera, così i bordi si possono rifare. */
  async prendi(b, guida) {
    const W = b.width, H = b.height, c = new OffscreenCanvas(W, H), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close();
    const orig = await c.convertToBlob({ type: "image/jpeg", quality: 0.92 }), d = x.getImageData(0, 0, W, H); c.width = c.height = 0;
    const p = await cerca(piccola(d), guida); return { orig, punti: p || INTERA, trovato: !!p, blob: await taglia(d, p || INTERA) };
  },
  async ritaglia(b, punti) { return { blob: await taglia(daBitmap(b), punti) }; },
  async cerca(b) { return { punti: await cerca(daBitmap(b, 720)) }; },
  async applica(b, nome, forza) { const d = daBitmap(b, 3508), o = await inBitmap(filtra(cv, d.data, d.width, d.height, nome, forza), d.width, d.height); return { b: o, __trasferisci: [o] }; },
  async filtra(forza) {
    const t = ms(), g = altoContrasto(cv, dritta.data, dritta.width, dritta.height, forza), m = ms() - t;
    const bn = await inBitmap(grigioInRgba(g), dritta.width, dritta.height); return { bn, ms: m, __trasferisci: [bn] };
  },
});
