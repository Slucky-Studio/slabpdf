import { servi } from "../lib/rpc.js"; import { spazi } from "../lib/lettura.js";
import * as ort from "onnxruntime-web"; // la build usa la versione solo WASM, servita dal sito stesso
import { PaddleOcrService } from "ppu-paddle-ocr/web";
const ms = () => performance.now(), v = (p) => new URL("../vendor/" + p, self.location.href).href;
ort.env.wasm.wasmPaths = v("ort/");
let s;
const M = {
  tiny: { detection: "PP-OCRv6_tiny_det.ort", recognition: "PP-OCRv6_tiny_rec.ort", charactersDictionary: "ppocrv6_tiny_dict.txt" },
  small: { detection: "PP-OCRv6_small_det.ort", recognition: "PP-OCRv6_small_rec.ort", charactersDictionary: "ppocrv6_dict.txt" },
};
const tela = (b) => { const c = new OffscreenCanvas(b.width, b.height); c.getContext("2d").drawImage(b, 0, 0); b.close(); return c; };
const tinta = [0x5a, 0x46, 0x36];
// Se il foglio era già piatto il modello lascia il bordo aggiunto: si tolgono le righe e le colonne che ne contengono ancora.
function senzaCornice(u) {
  const n = 240, c = new OffscreenCanvas(n, n), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(u, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, cornice = (i, j) => { const k = (j * n + i) * 4; return Math.abs(d[k] - tinta[0]) + Math.abs(d[k + 1] - tinta[1]) + Math.abs(d[k + 2] - tinta[2]) < 30; };
  let a = 0, b = n, l = 0, r = n; const max = Math.round(n * 0.16);
  let soglia; const riga = (j) => { let s = 0; for (let i = l; i < r; i++) s += cornice(i, j); return s > (r - l) * soglia; }, col = (i) => { let s = 0; for (let j = a; j < b; j++) s += cornice(i, j); return s > (b - a) * soglia; };
  // prima le fasce intere, poi le schegge rimaste: al contrario le fasce laterali farebbero tagliare troppo in alto
  for (soglia of [0.6, 0.04]) { while (a < max && riga(a)) a++; while (n - b < max && riga(b - 1)) b--; while (l < max && col(l)) l++; while (n - r < max && col(r - 1)) r--; }
  if (a) a++; if (l) l++; if (b < n) b--; if (r < n) r--; // via anche l'ultima riga sfumata
  return { x: (l / n) * u.width, y: (a / n) * u.height, w: ((r - l) / n) * u.width, h: ((b - a) / n) * u.height };
}
servi({
  async carica(nome, fili, opz = {}) {
    ort.env.wasm.numThreads = fili; const t = ms();
    const model = Object.fromEntries(Object.entries(M[nome]).map(([k, f]) => [k, v("modelli/" + f)]));
    s = new PaddleOcrService({ model, session: { executionProviders: ["wasm"], graphOptimizationLevel: "all" }, detection: opz.trova || {}, recognition: opz.leggi || {} });
    await s.initialize(); return { ms: ms() - t, fili: ort.env.wasm.numThreads };
  },
  async caricaRaddrizza(fili) {
    ort.env.wasm.numThreads = fili; const t = ms();
    s = new PaddleOcrService({ model: { unwarping: v("modelli/UVDoc_grid.onnx") }, text: { enabled: false }, unwarping: { enabled: true }, session: { executionProviders: ["wasm"] } });
    await s.initialize(); return { ms: ms() - t };
  },
  /** I pezzi di testo trovati, con i riquadri in frazioni della pagina (0..1). L'ordine lo decide lib/lettura.js. */
  async pagina(b) {
    const W = b.width, H = b.height, t = ms(), r = await s.recognize(tela(b), { noCache: true });
    return { ms: ms() - t, pezzi: r.lines.flat().map(({ text, box, confidence }) => ({ t: spazi(text), c: +confidence.toFixed(3), x: box.x / W, y: box.y / H, w: box.width / W, h: box.height / H })) };
  },
  async leggi(b) { const c = tela(b), t = ms(), r = await s.recognize(c); return { testo: r.text, ms: ms() - t }; },
  // Il modello vuole un po' di sfondo attorno al foglio: senza, taglia titolo e margini. Gli si aggiunge un bordo scuro.
  async spiana(b) {
    const W = b.width, H = b.height, m = 0.14, c = new OffscreenCanvas(Math.round(W * (1 + 2 * m)), Math.round(H * (1 + 2 * m))), x = c.getContext("2d");
    x.fillStyle = "#5a4636"; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, Math.round(W * m), Math.round(H * m)); b.close();
    const t = ms(), r = await s.unwarp(c), durata = ms() - t, o = new OffscreenCanvas(W, H), y = o.getContext("2d");
    y.imageSmoothingQuality = "high"; const u = r.canvas || r.image || r, q = senzaCornice(u); y.drawImage(u, q.x, q.y, q.w, q.h, 0, 0, W, H);
    return { ms: durata, distorsione: r.distortion, blob: await o.convertToBlob({ type: "image/jpeg", quality: 0.92 }) };
  },

});
