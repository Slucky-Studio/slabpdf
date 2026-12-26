import test from "node:test"; import assert from "node:assert/strict"; import * as mupdf from "mupdf";
import { confronta, confrontaPagine, abbina, daParole } from "../src/lib/differenze.js";
import { apri } from "../src/lib/pdf-strumenti.js";
const righe = (n, extra = {}) => Array.from({ length: 12 }, (_, r) => extra[r] ?? `Clausola ${n}.${r + 1}: il conduttore paga il canone ogni mese`);
/** Ogni pagina: { righe, rett: disegno in più, dx, dy, k: spostamento e scala del contenuto } */
function doc(pagine) {
  const d = new mupdf.PDFDocument(), res = d.addObject({ Font: { F1: d.addSimpleFont(new mupdf.Font("Helvetica")) } });
  for (const { t = [], rett = "", dx = 0, dy = 0, k = 1 } of pagine) d.insertPage(-1, d.addPage([0, 0, 595, 842], 0, res, `q ${k} 0 0 ${k} ${dx} ${dy} cm ${t.map((x, i) => `BT /F1 13 Tf 60 ${760 - i * 26} Td (${x}) Tj ET`).join(" ")} ${rett} Q`));
  return apri(mupdf, d.saveToBuffer("compress").asUint8Array().slice());
}
const tutte = (a, b) => { const r = confronta(mupdf, a, b); return { ...r, zone: r.coppie.map(([i, j], k) => (i === null || j === null ? null : confrontaPagine(mupdf, a, b, i, j, r.punti[k]).zone)) }; };

test("documenti uguali: nessuna differenza", () => {
  const P = [{ t: righe(1) }, { t: righe(2), rett: "100 100 200 80 re f" }], r = tutte(doc(P), doc(P));
  assert.equal(r.cambi.length, 0); assert.deepEqual(r.coppie, [[0, 0], [1, 1]]); assert.deepEqual(r.zone, [[], []]);
});
test("una parola cambiata si trova, con la posizione giusta", () => {
  const r = tutte(doc([{ t: righe(1) }]), doc([{ t: righe(1, { 4: "Clausola 1.5: il conduttore paga il canone ogni anno" }) }]));
  assert.equal(r.cambi.length, 1); const [c] = r.cambi; assert.equal(c.prima.testo, "mese"); assert.equal(c.dopo.testo, "anno");
  assert.ok(Math.abs(c.dopo.riquadri[0].y - (842 - 760 + 4 * 26) / 842) < 0.03);
  assert.equal(r.zone[0].length, 1); assert.ok(Math.abs(r.zone[0][0].y - c.dopo.riquadri[0].y) < 0.03);
});
test("pagina inserita in mezzo: le altre restano abbinate", () => {
  const r = confronta(mupdf, doc([{ t: righe(1) }, { t: righe(3) }]), doc([{ t: righe(1) }, { t: ["Allegato nuovo con parole mai viste prima"] }, { t: righe(3) }]));
  assert.deepEqual(r.coppie, [[0, 0], [null, 1], [1, 2]]); assert.equal(r.cambi.length, 1); assert.equal(r.cambi[0].prima, null); assert.match(r.cambi[0].dopo.testo, /Allegato nuovo/);
});
test("un disegno aggiunto si vede anche se il testo è identico", () => {
  const r = tutte(doc([{ t: righe(1) }]), doc([{ t: righe(1), rett: "350 150 120 60 re f" }]));
  assert.equal(r.cambi.length, 0); assert.equal(r.zone[0].length, 1); const [z] = r.zone[0]; assert.ok(Math.abs(z.x - 350 / 595) < 0.03 && Math.abs(z.y - (842 - 210) / 842) < 0.03, JSON.stringify(z));
});
test("contenuto spostato e rimpicciolito (come una seconda scansione): con il testo si riallinea", () => {
  const r = tutte(doc([{ t: righe(1) }]), doc([{ t: righe(1), k: 0.95, dx: 22, dy: 15, rett: "350 150 120 60 re f" }]));
  assert.equal(r.cambi.length, 0); assert.equal(r.zone[0].length, 1, JSON.stringify(r.zone[0]));
});
test("solo immagini: un piccolo spostamento si compensa e la macchia si trova", () => {
  const forme = "80 600 300 40 re f 80 500 200 25 re f 400 300 60 200 re f", r = tutte(doc([{ rett: forme }]), doc([{ rett: forme + " 150 150 90 50 re f", dx: 8, dy: -6 }]));
  assert.deepEqual(r.senzaTesto, { a: [0], b: [0] }); assert.equal(r.zone[0].length, 1, JSON.stringify(r.zone[0]));
});
test("abbina e allineamento da soli", () => {
  assert.deepEqual(abbina(2, 0, () => 0), [[0, null], [1, null]]); assert.equal(daParole([[0, 0, 0, 0]]), null);
  const p = Array.from({ length: 40 }, (_, i) => { const u = (i % 8) / 10, v = Math.floor(i / 8) / 6; return [u * 1.1 + 0.02, v * 0.9 + 0.03, u, v]; }); p[3][0] += 0.4;
  const t = daParole(p); assert.ok(Math.abs(t.sx - 1.1) < 0.01 && Math.abs(t.sy - 0.9) < 0.01 && Math.abs(t.dx - 0.02) < 0.01, JSON.stringify(t));
});
