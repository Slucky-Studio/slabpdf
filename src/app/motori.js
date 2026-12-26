import { Operaio } from "../lib/rpc.js";
const u = (p) => new URL(p, document.baseURI).href, vivi = {};
const TIPI = { pdf: ["workers/pdf.js", { type: "module" }], img: ["workers/immagini.js", {}], scatto: ["workers/immagini.js", {}], ocr: ["workers/paddle.js", { type: "module" }, "carica", ["tiny", self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1]], dritto: ["workers/paddle.js", { type: "module" }, "caricaRaddrizza", [1]] };
/** Chiede un lavoro a un motore. Se il motore cade, al prossimo uso riparte da zero. */
export async function chiedi(tipo, op, args = [], trasf = []) {
  let m = vivi[tipo];
  if (!m) { const o = new Operaio(u(TIPI[tipo][0]), TIPI[tipo][1]); m = vivi[tipo] = { o, pronto: o.chiedi(TIPI[tipo][2] || "carica", TIPI[tipo][3]) }; o.w.addEventListener("error", () => ferma(tipo, m)); }
  try { await m.pronto; } catch (e) { ferma(tipo, m); throw new Error("Il motore non parte: serve la rete la prima volta"); }
  return m.o.chiedi(op, args, trasf);
}
function ferma(tipo, m) { if (vivi[tipo] === m) { m.o.chiudi(); delete vivi[tipo]; } }
export const spegni = (tipo) => { if (vivi[tipo]) ferma(tipo, vivi[tipo]); };
