import { servi } from "../lib/rpc.js";
const ms = () => performance.now();
let mupdf;
const testoPagina = (p) => p.toStructuredText("preserve-whitespace").asText();
function crea(n, segreto) {
  const doc = new mupdf.PDFDocument();
  const f = doc.addSimpleFont(new mupdf.Font("Helvetica"));
  const res = doc.addObject({ Font: { F1: f } });
  for (let i = 1; i <= n; i++) {
    let s = `BT /F1 18 Tf 60 780 Td (Pagina ${i}) Tj ET BT /F1 11 Tf 14 TL 60 750 Td `;
    for (let r = 0; r < 40; r++) s += `(Riga ${r + 1} del documento di prova numero ${i}.) Tj T* `;
    s += "ET"; if (segreto && i === 1) s += ` BT /F1 14 Tf 60 120 Td (${segreto}) Tj ET`;
    doc.insertPage(-1, doc.addPage([0, 0, 595, 842], 0, res, s));
  }
  return doc;
}
servi({
  async carica() {
    const t = ms();
    globalThis.$libmupdf_wasm_Module = { locateFile: (p) => new URL("../vendor/" + p, self.location.href).href };
    mupdf = await import("mupdf"); return { ms: ms() - t };
  },
  organizza(n) {
    const t0 = ms(), a = crea(n), b = crea(20), t1 = ms();
    for (let i = 0; i < b.countPages(); i++) a.graftPage(-1, b, i);
    a.deletePage(0); a.findPage(0).put("Rotate", 90);
    const buf = a.saveToBuffer("compress"), t2 = ms(), pagine = a.countPages(), kb = buf.getLength() / 1024;
    const c = mupdf.Document.openDocument(buf.asUint8Array().slice(), "application/pdf");
    const ok = c.countPages() === n + 19 && testoPagina(c.loadPage(n + 18)).includes("Pagina 20");
    return { ok, pagine, kb, msCrea: t1 - t0, msUnisci: t2 - t1 };
  },
  disegna(dpi) {
    const d = crea(3), t = ms(), k = dpi / 72; let px;
    for (let i = 0; i < 3; i++) { px = d.loadPage(i).toPixmap(mupdf.Matrix.scale(k, k), mupdf.ColorSpace.DeviceRGB, false); if (i < 2) px.destroy(); }
    return { ms: (ms() - t) / 3, w: px.getWidth(), h: px.getHeight() };
  },
  redigi() {
    const S = "SEGRETO-4711", d = crea(1, S), p = d.loadPage(0), t = ms(), q = p.search(S);
    if (!q.length) return { ok: false, motivo: "testo di prova non trovato" };
    const prima = d.saveToBuffer("decompress").asUint8Array().slice();
    if (!testoPagina(p).includes("4711") || !new TextDecoder("latin1").decode(prima).includes("4711")) return { ok: false, motivo: "i controlli non vedono il testo nemmeno prima di oscurarlo" };
    const u = q[0][0], xs = [u[0], u[2], u[4], u[6]], ys = [u[1], u[3], u[5], u[7]];
    const a = p.createAnnotation("Redact"); a.setRect([Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1]); a.update();
    p.applyRedactions(true, 2);
    const by = d.saveToBuffer("garbage=4,decompress,clean").asUint8Array().slice(), m = ms() - t;
    const r = mupdf.Document.openDocument(by, "application/pdf").loadPage(0), tx = testoPagina(r), grezzo = new TextDecoder("latin1").decode(by);
    // controlla ricerca, estrazione del testo e byte grezzi del file non compresso
    return { ok: !tx.includes("4711") && !r.search("4711").length && !grezzo.includes("4711") && tx.includes("Riga 40"), ms: m };
  },
  /** Una pagina A4 per ogni immagine JPEG. */
  daImmagini(lista) {
    const doc = new mupdf.PDFDocument();
    for (const jpg of lista) {
      const im = new mupdf.Image(jpg), w = im.getWidth(), h = im.getHeight(), W = w > h ? 842 : 595, H = w > h ? 595 : 842, k = Math.min(W / w, H / h);
      const res = doc.addObject({ XObject: { I: doc.addImage(im) } });
      doc.insertPage(-1, doc.addPage([0, 0, W, H], 0, res, `q ${w * k} 0 0 ${h * k} ${(W - w * k) / 2} ${(H - h * k) / 2} cm /I Do Q`));
    }
    const by = doc.saveToBuffer("compress").asUint8Array().slice(); return { by, __trasferisci: [by.buffer] };
  },
  esamina(by) { const d = mupdf.Document.openDocument(by, "application/pdf"); let t = ""; for (let i = 0; i < d.countPages(); i++) t += testoPagina(d.loadPage(i)); return { pagine: d.countPages(), testo: t }; },
  password() {
    const t = ms(), by = crea(5).saveToBuffer("encrypt=aes-256,user-password=prova,owner-password=prova2").asUint8Array().slice();
    const d = mupdf.Document.openDocument(by, "application/pdf");
    return { ok: d.needsPassword() && !d.authenticatePassword("sbagliata") && d.authenticatePassword("prova") > 0 && d.countPages() === 5, ms: ms() - t };
  },
});
