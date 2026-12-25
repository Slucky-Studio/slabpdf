import test from "node:test"; import assert from "node:assert/strict"; import * as mupdf from "mupdf";
import { apri, esegui, testoDi, comprimi } from "../src/lib/pdf-strumenti.js";
function crea(n, nome, extra = {}) { const d = new mupdf.PDFDocument(), f = d.addSimpleFont(new mupdf.Font("Helvetica")), r = d.addObject({ Font: { F1: f } }); for (let i = 1; i <= n; i++) d.insertPage(-1, d.addPage([0, 0, 595, 842], extra.ruota || 0, r, `BT /F1 18 Tf 60 780 Td (${nome} ${i}) Tj ET`)); return d.saveToBuffer("compress").asUint8Array().slice(); }
const usa = (nome, bys, o, pw) => esegui(mupdf, nome, bys.map((b) => apri(mupdf, b, pw)), o).file.map((f) => ({ ...f, t: f.by && !/encrypt/i.test(new TextDecoder("latin1").decode(f.by)) ? testoDi(apri(mupdf, f.by)) : null }));
const A = crea(5, "Alfa"), B = crea(2, "Beta");
test("unisci, dividi, estrai, elimina, riordina", () => {
  let [r] = usa("Unisci", [A, B]); assert.equal(r.pagine, 7); assert.match(r.t[5], /Beta 1/);
  assert.deepEqual(usa("Dividi", [A], { modo: "Ogni 2 pagine" }).map((f) => f.pagine), [2, 2, 1]); assert.deepEqual(usa("Dividi", [A], { modo: "A metà" }).map((f) => f.pagine), [3, 2]);
  assert.deepEqual(usa("Estrai pagine", [A], { pagine: [1, 3] })[0].t, ["Alfa 2", "Alfa 4"]); assert.deepEqual(usa("Elimina pagine", [A], { pagine: [0, 4] })[0].t, ["Alfa 2", "Alfa 3", "Alfa 4"]);
  assert.deepEqual(usa("Riordina", [B], { ordine: [1, 0] })[0].t, ["Beta 2", "Beta 1"]); assert.throws(() => usa("Elimina pagine", [B], { pagine: [0, 1] }), /almeno una/);
});
test("ruota solo le pagine scelte", () => { const [r] = usa("Ruota", [B], { pagine: [1], verso: "A destra" }), d = apri(mupdf, r.by); assert.deepEqual([0, 1].map((i) => { const b = d.loadPage(i).getBounds(); return Math.round(b[2] - b[0]); }), [595, 842]); });
test("numeri, filigrana e intestazioni restano visibili e dritti anche su pagine ruotate", () => {
  for (const ruota of [0, 90, 180, 270]) {
    const by = crea(2, "Gamma", { ruota }); const [r] = usa("Numeri pagina", [by], { dove: "In basso", formato: "1 di 3" }), d = apri(mupdf, r.by), p = d.loadPage(1), b = p.getBounds(), q = p.search("2 di 2")[0][0];
    const xm = (q[0] + q[2]) / 2, ym = (q[1] + q[5]) / 2; assert.ok(Math.abs(xm - (b[0] + b[2]) / 2) < 4, `x ${xm} con ${ruota}`); assert.ok(b[3] - ym < 40, `y ${ym} con ${ruota}`); assert.ok(q[2] > q[0] && Math.abs(q[3] - q[1]) < 1, "testo storto");
    assert.match(usa("Filigrana", [by], { scritta: "Perché € 5", trasparenza: 60, direzione: "Diagonale" })[0].t[0].replace(/\s+/g, " "), /Gamma 1/);
  }
  assert.match(usa("Intestazioni", [B], { alto: "Città è € 5", basso: "sotto", data: true })[0].t[0], /Città è € 5/);
});
test("password: chiude, rifiuta quella sbagliata, sblocca", () => {
  const [r] = usa("Password", [A], { pw: "gatto7" }); assert.throws(() => apri(mupdf, r.by), /^Error: PASSWORD$/); assert.throws(() => apri(mupdf, r.by, "cane"), /SBAGLIATA/); assert.equal(apri(mupdf, r.by, "gatto7").countPages(), 5);
  const [s] = usa("Sblocca", [r.by], {}, "gatto7"); assert.equal(apri(mupdf, s.by).countPages(), 5); assert.throws(() => usa("Password", [A], { pw: "a,b" }), /virgole/);
  const [u] = usa("Ruota", [r.by], { pagine: [0], verso: "A destra" }, "gatto7"); assert.throws(() => apri(mupdf, u.by), /PASSWORD/, "un file protetto deve restare protetto");
  assert.throws(() => apri(mupdf, new TextEncoder().encode("non sono un pdf")));
});
test("ritaglia, proprietà, ripara, testo", () => {
  const d = apri(mupdf, usa("Ritaglia", [A], { mm: 10 })[0].by), b = d.loadPage(0).getBounds(); assert.ok(Math.abs(b[2] - b[0] - (595 - 56.7)) < 1);
  const p = apri(mupdf, usa("Proprietà", [A], { titolo: "Città", autore: "", pulisci: true })[0].by); assert.equal(p.getMetaData("info:Title"), "Città");
  const rotto = A.slice(0, A.length - 120); assert.equal(usa("Ripara", [rotto])[0].pagine, 5); assert.match(esegui(mupdf, "Estrai testo", [apri(mupdf, A)]).testo, /Pagina 3\n\nAlfa 3/);
});
test("comprimi riduce una foto e lascia intatto il testo", async () => {
  const W = 1600, H = 1200, px = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, W, H], false), k = px.getPixels(); let x = 7; for (let i = 0; i < k.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; k[i] = x & 255; }
  const d = new mupdf.PDFDocument(), im = d.addImage(new mupdf.Image(px)), f = d.addSimpleFont(new mupdf.Font("Helvetica")), r = d.addObject({ XObject: { I: im }, Font: { F1: f } }); d.insertPage(-1, d.addPage([0, 0, 595, 842], 0, r, "q 500 0 0 375 40 300 cm /I Do Q BT /F1 18 Tf 60 780 Td (Resto qui) Tj ET"));
  const by = d.saveToBuffer("compress").asUint8Array().slice(), c = await comprimi(mupdf, apri(mupdf, by), "Molto", async (p) => ({ by: p.asJPEG(40), w: p.getWidth(), h: p.getHeight() }));
  assert.equal(c.fatte, 1); assert.ok(c.by.length < by.length * 0.8, `${c.by.length} di ${by.length}`); const z = apri(mupdf, c.by); assert.match(testoDi(z)[0], /Resto qui/); const q = z.loadPage(0).toPixmap([1, 0, 0, 1, 0, 0], mupdf.ColorSpace.DeviceRGB, false).getPixels(); let n = 0; for (let i = 0; i < q.length; i++) if (q[i] < 200) n++; assert.ok(n > 100000, "immagine sparita");
});
test("firma: finisce dove la si vede, anche su pagine ruotate", () => {
  const pm = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 100, 50], false); pm.clear(0); const by = pm.asPNG();
  for (const ruota of [0, 90, 180, 270]) {
    const [r] = esegui(mupdf, "Firma", [apri(mupdf, crea(2, "Alfa", { ruota }))], { firme: [{ pag: 1, x: 0.7, y: 0.8, w: 0.2, by }] }).file;
    const d = apri(mupdf, r.by), vede = (i, x, y) => { const q = d.loadPage(i).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB), p = q.getPixels(), o = Math.round(y * q.getHeight()) * q.getStride() + Math.round(x * q.getWidth()) * 3; return p[o]; };
    assert.ok(vede(1, 0.7, 0.8) < 40, "firma, rotazione " + ruota); assert.ok(vede(1, 0.3, 0.8) > 200); assert.ok(vede(0, 0.7, 0.8) > 200, "l'altra pagina resta pulita"); assert.match(testoDi(d)[1], /Alfa 2/);
  }
});
