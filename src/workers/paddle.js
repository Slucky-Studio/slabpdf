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
servi({
  async carica(nome, fili, opz = {}) {
    ort.env.wasm.numThreads = fili; const t = ms();
    const model = Object.fromEntries(Object.entries(M[nome]).map(([k, f]) => [k, v("modelli/" + f)]));
    s = new PaddleOcrService({ model, session: { executionProviders: ["wasm"], graphOptimizationLevel: "all" }, detection: opz.trova || {}, recognition: opz.leggi || {} });
    await s.initialize(); return { ms: ms() - t, fili: ort.env.wasm.numThreads };
  },
  /** I pezzi di testo trovati, con i riquadri in frazioni della pagina (0..1). L'ordine lo decide lib/lettura.js. */
  async pagina(b) {
    const W = b.width, H = b.height, t = ms(), r = await s.recognize(tela(b), { noCache: true });
    return { ms: ms() - t, pezzi: r.lines.flat().map(({ text, box, confidence }) => ({ t: spazi(text), c: +confidence.toFixed(3), x: box.x / W, y: box.y / H, w: box.width / W, h: box.height / H })) };
  },
  async leggi(b) { const c = tela(b), t = ms(), r = await s.recognize(c); return { testo: r.text, ms: ms() - t }; },
});
