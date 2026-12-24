import { servi } from "../lib/rpc.js";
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
  async carica(nome, fili, spazi = false) {
    ort.env.wasm.numThreads = fili; const t = ms();
    const model = Object.fromEntries(Object.entries(M[nome]).map(([k, f]) => [k, v("modelli/" + f)]));
    s = new PaddleOcrService({ model, session: { executionProviders: ["wasm"], graphOptimizationLevel: "all" }, recognition: { spaceRecovery: spazi } });
    await s.initialize(); return { ms: ms() - t, fili: ort.env.wasm.numThreads };
  },
  async caricaRaddrizza(fili) {
    ort.env.wasm.numThreads = fili; const t = ms();
    s = new PaddleOcrService({ model: { unwarping: v("modelli/UVDoc_grid.onnx") }, text: { enabled: false }, unwarping: { enabled: true }, session: { executionProviders: ["wasm"] } });
    await s.initialize(); return { ms: ms() - t };
  },
  async leggi(b) { const c = tela(b), t = ms(), r = await s.recognize(c); return { testo: r.text, ms: ms() - t }; },
  async spiana(b) {
    const c = tela(b), t = ms(), r = await s.unwarp(c), m = ms() - t, o = r.canvas || r.image || r;
    const bm = await createImageBitmap(o); return { ms: m, distorsione: r.distortion, img: bm, __trasferisci: [bm] };
  },
});
