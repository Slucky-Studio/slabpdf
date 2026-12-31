import { fileDi, quattro, senza, miei, registra } from "../lib/caratteri.js"; import * as AR from "../app/archivio.js";
import { servi } from "../lib/rpc.js";
import { apri, esegui, comprimi, mettiTesto, haStrato, intoccabile, trovaIn, haFirme, testoSopra } from "../lib/pdf-strumenti.js";
import { leggiSegni, togliSegni, applicaSegni, parole, paroleTutte, cercaTutto, testoNormale, oscura } from "../lib/pdf-segni.js";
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
/* ---- app ---- */
let letto; // documento aperto nel lettore
let daLeggere; // documento aperto dalla lettura del testo, separato dal lettore
let conf; // i due documenti messi a confronto
const presi = new Map();
async function prendiCaratteri(nomi) { const f = {}; for (const n of nomi) { if (miei.has(n)) { f[n] = miei.get(n); continue; } if (!presi.has(n)) { const via = new URL(`../vendor/office/${n}.ttf`, self.location.href), prendi = () => fetch(via).catch(() => null); let r = await prendi(); if (!r?.ok) { await new Promise((z) => setTimeout(z, 1200)); r = await prendi(); } /* un intoppo di rete si riprova */ if (!r?.ok) throw new Error("Mancano i caratteri: serve la rete la prima volta"); presi.set(n, new Uint8Array(await r.arrayBuffer())); } f[n] = presi.get(n); } return f; }
/** I file dei caratteri usati dai testi annotati. */
const caratteri = async (l) => { const testi = l.filter((o) => o.t === "testo"); if (testi.length) await importati(); return prendiCaratteri(new Set(testi.map(fileDi).filter(Boolean))); };
let archivio;
/** I caratteri importati stanno nell'archivio: si rileggono solo quelli non ancora visti. */
async function importati() { await (archivio ||= AR.apriArchivio()); for (const k of await AR.chiaviVarie("ff:")) { const r = await AR.leggiVario(k); if (r) registra(r); } }
let segnato; // documento aperto per annotare o oscurare: in memoria senza annotazioni, che le disegna la pagina
const immagineDi = async (d, i, largo, extra = true) => {
  const p = d.loadPage(i), b = p.getBounds(), w0 = b[2] - b[0], h0 = b[3] - b[1], k = (h0 > w0 * 1.7 ? Math.min(largo, Math.sqrt((13e6 * w0) / h0)) : largo) / w0, x = p.toPixmap(mupdf.Matrix.scale(k, k), mupdf.ColorSpace.DeviceRGB, false, extra);
  const w = x.getWidth(), h = x.getHeight(), st = x.getStride(), s = x.getPixels(), o = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, j = 0; y < h; y++) for (let c = y * st, e = c + w * 3; c < e; c += 3, j += 4) { o[j] = s[c]; o[j + 1] = s[c + 1]; o[j + 2] = s[c + 2]; o[j + 3] = 255; }
  x.destroy(); p.destroy(); return new ImageData(o, w, h);
};
const jpeg = async (id, q) => { const c = new OffscreenCanvas(id.width, id.height); c.getContext("2d").putImageData(id, 0, 0); const b = await c.convertToBlob({ type: "image/jpeg", quality: q }); c.width = c.height = 0; return b; };
const inJpeg = async (px, lato, q) => {
  const w = px.getWidth(), h = px.getHeight(), st = px.getStride(), s = px.getPixels(), o = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, j = 0; y < h; y++) for (let c = y * st, e = c + w * 3; c < e; c += 3, j += 4) { o[j] = s[c]; o[j + 1] = s[c + 1]; o[j + 2] = s[c + 2]; o[j + 3] = 255; }
  const k = Math.min(1, lato / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), b = await createImageBitmap(new ImageData(o, w, h)), c = new OffscreenCanvas(W, H), g = c.getContext("2d");
  g.imageSmoothingQuality = "high"; g.drawImage(b, 0, 0, W, H); b.close(); const f = await c.convertToBlob({ type: "image/jpeg", quality: q }); c.width = c.height = 0; return { by: new Uint8Array(await f.arrayBuffer()), w: W, h: H };
};
const byte = async (b) => new Uint8Array(await b.arrayBuffer());
const senzaSegni = (d) => { for (let i = 0; i < d.countPages(); i++) { const p = d.loadPage(i); togliSegni(p); p.destroy(); } return d; };
servi({
  /** Il motore dei PDF sa leggere questo carattere? */
  async provaFont(by) { new mupdf.Font("prova", by).destroy?.(); return true; },
  async info(blob, pw) { const d = apri(mupdf, await byte(blob), pw), r = { firmato: haFirme(d), pagine: d.countPages(), copertina: await jpeg(await immagineDi(d, 0, 180), 0.8), titolo: d.getMetaData("info:Title") || "", autore: d.getMetaData("info:Author") || "" }; d.destroy(); return r; },
  async leggi(blob, pw) { letto?.destroy(); letto = null; letto = apri(mupdf, await byte(blob), pw); const m = []; for (let i = 0; i < letto.countPages(); i++) { const p = letto.loadPage(i), b = p.getBounds(); m.push([b[2] - b[0], b[3] - b[1]]); p.destroy(); } return m; },
  async pagina(i, largo) { if (!letto) throw new Error("chiuso"); const b = await createImageBitmap(await immagineDi(letto, i, largo)); return { b, __trasferisci: [b] }; },
  async foto(i, dpi, tipo, q) { const p = letto.loadPage(i), b = p.getBounds(); p.destroy(); const id = await immagineDi(letto, i, Math.min(5000, ((b[2] - b[0]) * dpi) / 72)), c = new OffscreenCanvas(id.width, id.height); c.getContext("2d").putImageData(id, 0, 0); const f = await c.convertToBlob({ type: tipo, quality: q }); c.width = c.height = 0; return f; },
  async ocrApri(blob) { daLeggere?.destroy(); daLeggere = null; daLeggere = senzaSegni(apri(mupdf, await byte(blob))); return { n: daLeggere.countPages(), intoccabile: intoccabile(daLeggere) }; },
  async ocrViva(blob) { if (!daLeggere) daLeggere = senzaSegni(apri(mupdf, await byte(blob))); },
  ocrInfo(i) { const p = daLeggere.loadPage(i), b = p.getBounds(), testo = testoPagina(p).trim(); let foto = false; if (testo && testo.length < 30) p.toStructuredText("preserve-images").walk({ onImageBlock() { foto = true; } }); p.destroy(); return { w: b[2] - b[0], h: b[3] - b[1], testo, suo: testo.length >= 30 || (!!testo && !foto), nostro: haStrato(daLeggere, i) }; },
  async ocrFoto(i, lato) { const p = daLeggere.loadPage(i), b = p.getBounds(); p.destroy(); const w = b[2] - b[0], h = b[3] - b[1], x = await createImageBitmap(await immagineDi(daLeggere, i, h > w * 1.7 ? 1800 : Math.max(1, Math.round((lato * w) / Math.max(w, h))))); return { b: x, __trasferisci: [x] }; },
  /** Scrive il testo invisibile e controlla che il file nuovo si riapra prima di consegnarlo. */
  async ocrScrivi(blob, pagine) { const d = apri(mupdf, await byte(blob)), f = mettiTesto(mupdf, d, pagine); d.destroy(); const c = apri(mupdf, f.by.slice()), n = c.countPages(); c.destroy(); return { blob: new Blob([f.by], { type: "application/pdf" }), pagine: n }; },
  /** Le scritte aggiunte sopra le pagine, da unire al testo letto. */
  async sopra(blob) { const d = apri(mupdf, await byte(blob)), t = testoSopra(d); d.destroy(); return t; },
  ocrChiudi() { daLeggere?.destroy(); daLeggere = null; },
  trova(i, q) { const p = letto.loadPage(i), r = trovaIn(p, q); p.destroy(); return r; },
  async segnaApri(blob) {
    segnato?.destroy(); segnato = null; const d = apri(mupdf, await byte(blob)), pagine = [], fermo = intoccabile(d);
    for (let i = 0; i < d.countPages(); i++) { const p = d.loadPage(i); pagine.push({ b: p.getBounds(), segni: leggiSegni(p) }); p.destroy(); }
    segnato = senzaSegni(d); return { pagine, fermo };
  },
  async segnaPagina(i, largo) { const b = await createImageBitmap(await immagineDi(segnato, i, largo)); return { b, __trasferisci: [b] }; },
  segnaParole(i) { const p = segnato.loadPage(i), l = parole(p); p.destroy(); return l; },
  segnaChiudi() { segnato?.destroy(); segnato = null; },
  async segnaSalva(blob, cambi) { const file = await caratteri(Object.values(cambi).flatMap((c) => c.metti || [])), d = apri(mupdf, await byte(blob)), r = applicaSegni(d, cambi, { mupdf, file }); d.destroy(); apri(mupdf, r.by.slice()).destroy(); return { blob: new Blob([r.by], { type: "application/pdf" }), pagine: r.pagine }; },
  /** Cerca cosa oscurare in tutto il documento (riapre il file: il testo può essere appena stato letto). */
  async segnaCerca(blob, cosa) {
    const d = apri(mupdf, await byte(blob)), trovati = [], senzaTesto = [], pagine = [];
    for (let i = 0; i < d.countPages(); i++) { const p = d.loadPage(i), l = paroleTutte(p); if (!testoNormale(p)) senzaTesto.push(i); pagine.push(l); p.destroy(); }
    d.destroy(); cercaTutto(pagine, cosa).forEach((l, pag) => l.forEach((x) => trovati.push({ ...x, pag }))); return { trovati, senzaTesto };
  },
  async segnaOscura(blob, segni, segreti) { const d = apri(mupdf, await byte(blob)), l = []; for (let i = 0; i < d.countPages(); i++) { const p = d.loadPage(i); l.push(...leggiSegni(p)); p.destroy(); } const r = oscura(mupdf, d, segni, segreti, undefined, await caratteri(l)); d.destroy(); const { by, ...resto } = r; return { ...resto, blob: new Blob([by], { type: "application/pdf" }) }; },
  // la libreria dei certificati si carica solo quando serve
  async certificatoCrea(o) { const by = await (await import("../lib/firma.js")).creaCertificato(o); return by; },
  async certificatoInfo(p12, password) { const { apriCertificato } = await import("../lib/firma.js"), { nome, emittente, autofirmato, scade, der } = apriCertificato(p12, password); return { nome, emittente, autofirmato, scade: scade.getTime(), der }; },
  async firmaDigitale(blob, o) { const { firmaPdf } = await import("../lib/firma.js"), by = await firmaPdf(mupdf, await byte(blob), o); return new Blob([by], { type: "application/pdf" }); },
  async confApri(x, y) {
    conf?.d.forEach((d) => d.destroy()); conf = null;
    const d = [apri(mupdf, await byte(x.blob), x.pw), apri(mupdf, await byte(y.blob), y.pw)], l = await import("../lib/differenze.js"), r = l.confronta(mupdf, d[0], d[1]);
    conf = { d, coppie: r.coppie, punti: r.punti, l };
    const misure = d.map((z) => Array.from({ length: z.countPages() }, (_, i) => { const p = z.loadPage(i), b = p.getBounds(); p.destroy(); return [b[2] - b[0], b[3] - b[1]]; }));
    return { coppie: r.coppie, cambi: r.cambi, senzaTesto: r.senzaTesto, misure };
  },
  confCoppia(k) { const [i, j] = conf.coppie[k]; return conf.l.confrontaPagine(mupdf, conf.d[0], conf.d[1], i, j, conf.punti[k]); },
  async confPagina(lato, i, largo) { const b = await createImageBitmap(await immagineDi(conf.d[lato], i, largo)); return { b, __trasferisci: [b] }; },
  confChiudi() { conf?.d.forEach((d) => d.destroy()); conf = null; },
  async strumento(nome, file, opz) {
    const ds = []; for (const f of file) ds.push(apri(mupdf, await byte(f.blob), f.pw));
    for (const f of opz?.firme || []) f.by = await byte(f.blob);
    const r = nome === "Comprimi" ? { file: [await comprimi(mupdf, ds[0], opz.livello, inJpeg)] } : esegui(mupdf, nome, ds, opz);
    ds.forEach((d) => { try { d.destroy(); } catch {} });
    if (r.file) r.file = r.file.map((f) => ({ blob: new Blob([f.by], { type: "application/pdf" }), pagine: f.pagine }));
    return r;
  },
  /** Pagine che sono solo immagine: prima di convertirle va letto il testo. */
  async senzaTesto(blob, pw) { const d = apri(mupdf, await byte(blob), pw), l = []; for (let i = 0; i < d.countPages(); i++) { const p = d.loadPage(i); if (testoPagina(p).replace(/\s/g, "").length < 3) { let foto = false; p.toStructuredText("preserve-images").walk({ onImageBlock() { foto = true; } }); if (foto) l.push(i); } p.destroy(); } d.destroy(); return l; },
  /** Da PDF a .docx o .xlsx. I moduli si caricano solo quando servono. */
  /** Testo pulito e Markdown, dalla stessa analisi di «PDF in Word». */
  async testoPulito(blob, pw) {
    const d = apri(mupdf, await byte(blob), pw), sopra = testoSopra(d), r = (await import("../lib/pdf-word.js")).pdfInWord(mupdf, d); d.destroy();
    const o = (await import("../lib/docx-testo.js")).docxInTesto(r.by), l = sopra.flatMap((t, i) => (t ? [(sopra.length > 1 ? `Pagina ${i + 1}: ` : "") + t] : [])); if (!l.length) return o;
    return { ...o, testo: `${o.testo.trimEnd()}\n\nAggiunte\n${l.join("\n")}\n`, md: `${o.md.trimEnd()}\n\n## Aggiunte\n\n${l.map((t) => "- " + t.replace(/\n/g, " ")).join("\n")}\n` };
  },
  async inOffice(tipo, blob, pw) {
    const d = apri(mupdf, await byte(blob), pw), r = tipo === "word" ? (await import("../lib/pdf-word.js")).pdfInWord(mupdf, d) : (await import("../lib/pdf-excel.js")).pdfInExcel(mupdf, d); d.destroy(); const { by, ...resto } = r;
    return { ...resto, blob: new Blob([by], { type: "application/vnd.openxmlformats-officedocument." + (tipo === "word" ? "wordprocessingml.document" : "spreadsheetml.sheet") }) };
  },
  /** Da .docx o .xlsx a PDF, riaperto per controllo prima di consegnarlo. */
  async daOffice(tipo, blob) {
    const { CARATTERI } = await import("../lib/penna.js"), f = await prendiCaratteri(CARATTERI);
    const by = await byte(blob), r = tipo === "word" ? (await import("../lib/word-pdf.js")).wordInPdf(mupdf, by, f) : (await import("../lib/excel-pdf.js")).excelInPdf(mupdf, by, f), c = apri(mupdf, r.by.slice()), n = c.countPages(); c.destroy(); if (n !== r.pagine) throw new Error("il PDF creato non torna"); const { by: b2, ...resto } = r; return { ...resto, blob: new Blob([b2], { type: "application/pdf" }) };
  },
  async daNuovo(righe, titolo) {
    await importati();
    const { nuovoInPdf } = await import("../lib/nuovo.js"), usati = [...new Set(["Carlito", ...righe.flatMap((x) => x.r.map((z) => z.f))])].filter(quattro);
    const f = await prendiCaratteri(new Set(usati.flatMap(quattro)));
    for (const n of usati) quattro(n).forEach((file, q) => (f[`${senza(n)}-${["R", "B", "I", "BI"][q]}`] = f[file]));
    const r = nuovoInPdf(mupdf, righe, f, titolo), c = apri(mupdf, r.by.slice()), n = c.countPages(); c.destroy(); if (n !== r.pagine) throw new Error("il PDF creato non torna"); return { pagine: n, blob: new Blob([r.by], { type: "application/pdf" }) };
  },
  async pdfDaFoto(lista, a4) {
    const doc = new mupdf.PDFDocument();
    for (const b of lista) { const im = new mupdf.Image(await byte(b)), w = im.getWidth(), h = im.getHeight(), alta = a4 && h > w * 1.7, W = alta ? 595 : a4 ? (w > h ? 842 : 595) : w > h ? 842 : (842 * w) / h, H = alta ? (595 * h) / w : a4 ? (w > h ? 595 : 842) : w > h ? (842 * h) / w : 842, k = Math.min(W / w, H / h), res = doc.addObject({ XObject: { I: doc.addImage(im) } });
      doc.insertPage(-1, doc.addPage([0, 0, W, H], 0, res, `q ${w * k} 0 0 ${h * k} ${(W - w * k) / 2} ${(H - h * k) / 2} cm /I Do Q`)); im.destroy(); }
    const by = doc.saveToBuffer("compress").asUint8Array().slice(); doc.destroy(); return new Blob([by], { type: "application/pdf" });
  },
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
