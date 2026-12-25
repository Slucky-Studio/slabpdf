// Rete per gli angoli del foglio (DocCornerNet "lean", MIT) sul motore WebAssembly di scanic (MIT). Tutto in locale.
import { detectDocumentMl } from "../../node_modules/scanic/dist/scanic-mlDetector.js";
import { perRete } from "./foglio.js";
/** `pesi`: Uint8Array del file doccornernet_lean.bin */
export const creaRete = (pesi) => async (d, w, h) => {
  const r = await detectDocumentMl({ width: 1, height: 1 }, { modelBytes: pesi, numThreads: 1, inputData: perRete(d, w, h) }), c = r.corners;
  return c ? { p: [c.topLeft, c.topRight, c.bottomRight, c.bottomLeft].map((q) => [q.x, q.y]), s: r.score } : { p: [[0, 0], [1, 0], [1, 1], [0, 1]], s: 0 };
};
