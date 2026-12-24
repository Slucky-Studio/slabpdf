import { servi } from "../lib/rpc.js";
import { convertToPdf } from "docx-to-pdf-wasm";
servi({
  async leggero(docx) {
    const t = performance.now(), m = await WebAssembly.compileStreaming(fetch(new URL("../vendor/office/docx-leggero.wasm", self.location.href)));
    const c = performance.now(), pdf = await convertToPdf(m, docx); return { pdf, msCarica: c - t, ms: performance.now() - c };
  },
});
