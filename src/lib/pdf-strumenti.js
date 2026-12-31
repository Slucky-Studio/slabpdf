import { piatto } from "./lettura.js";
import { portaSegni } from "./pdf-segni.js";
// Operazioni sui PDF. Riceve `mupdf` da fuori: funziona nel worker e nei test.
export function apri(mupdf, by, pw) {
  const illeggibile = () => new Error("Questo file non è un PDF leggibile"); let d;
  try { d = mupdf.Document.openDocument(by, "application/pdf"); } catch { throw illeggibile(); }
  if (d.needsPassword() && !(pw && d.authenticatePassword(pw) > 0)) { d.destroy?.(); throw new Error(pw ? "PASSWORD_SBAGLIATA" : "PASSWORD"); }
  if (!d.isPDF() || d.countPages() < 1) throw illeggibile();
  return d;
}
const salva = (d, opz = "garbage=3,compress") => d.saveToBuffer(opz).asUint8Array().slice();
export const riquadro = (p) => { const l = (o) => { const a = o && o.isArray() ? [0, 1, 2, 3].map((i) => o.get(i).asNumber()) : null; return a && [Math.min(a[0], a[2]), Math.min(a[1], a[3]), Math.max(a[0], a[2]), Math.max(a[1], a[3])]; }; const m = l(p.getInheritable("MediaBox")) || [0, 0, 595, 842], c = l(p.getInheritable("CropBox")); return c ? [Math.max(m[0], c[0]), Math.max(m[1], c[1]), Math.min(m[2], c[2]), Math.min(m[3], c[3])] : m; };
export const giro = (p) => { const r = p.getInheritable("Rotate"); return (((r.isNumber() ? r.asNumber() : 0) % 360) + 360) % 360; };
const WIN = { "€": 128, "‚": 130, "„": 132, "…": 133, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151 };
const codifica = (s) => [...s].map((c) => { const n = WIN[c] || c.codePointAt(0); return n < 256 ? "\\" + n.toString(8).padStart(3, "0") : "?"; }).join("");
/** Matrice che porta dalle coordinate della pagina come la si vede (y in su) a quelle del PDF. */
export const versoPagina = ([x0, y0, x1, y1], r) => ({ 0: [1, 0, 0, 1, x0, y0], 90: [0, 1, -1, 0, x1, y0], 180: [-1, 0, 0, -1, x1, y1], 270: [0, -1, 1, 0, x0, y1] })[r];
function penna(mupdf, d) {
  const f = new mupdf.Font("Helvetica"), rif = d.addSimpleFont(f, "Latin"), gs = {};
  return {
    largo: (s, c) => [...s].reduce((t, k) => t + f.advanceGlyph(f.encodeCharacter(k.codePointAt(0)), 0), 0) * c,
    /** Scrive sopra la pagina i, in coordinate di come la si vede (anche se è ruotata). */
    scrivi(i, crea, alfa = 1, immagini = [], segno = null, caratteri = []) {
      const p = d.findPage(i), [x0, y0, x1, y1] = riquadro(p), r = giro(p), L = r % 180 ? y1 - y0 : x1 - x0, A = r % 180 ? x1 - x0 : y1 - y0;
      const m = versoPagina([x0, y0, x1, y1], r);
      const vecchie = p.getInheritable("Resources"), ris = d.newDictionary(); // copia: le risorse possono essere condivise fra pagine
      if (vecchie.isDictionary()) vecchie.forEach((v, k) => ris.put(k, v));
      for (const [tipo, nome, val] of [["Font", "SlabF", rif], ...caratteri.map(([n, v]) => ["Font", n, v]), ["ExtGState", "SlabG" + Math.round(alfa * 100), (gs[alfa] ||= d.addObject({ ca: alfa, CA: alfa }))]]) { const n = d.newDictionary(), o = ris.get(tipo); if (o.isDictionary()) o.forEach((v, k) => n.put(k, v)); n.put(nome, val); ris.put(tipo, n); }
      if (immagini.length) { const n = d.newDictionary(), o = ris.get("XObject"); if (o.isDictionary()) o.forEach((v, k) => n.put(k, v)); for (const [nome, val] of immagini) n.put(nome, val); ris.put("XObject", n); }
      p.put("Resources", ris);
      const c = p.get("Contents"), a = d.newArray(); a.push(d.addStream("q\n", {}));
      if (c.isArray()) c.forEach((v) => a.push(v)); else if (!c.isNull()) a.push(c);
      a.push(d.addStream(`\nQ q ${m.join(" ")} cm /SlabG${Math.round(alfa * 100)} gs ${crea(L, A)} Q\n`, segno || {})); p.put("Contents", a);
    },
    testo: (s, x, y, c, col = "0.1 0.1 0.12", mat) => `BT ${col} rg /SlabF ${c} Tf ${mat || "1 0 0 1"} ${x} ${y} Tm (${codifica(s)}) Tj ET`,
  };
}
/* ---- testo riconosciuto: invisibile, sopra la pagina, con un carattere senza disegni ---- */
const VUOTO = "AAEAAAAKAIAAAwAgT1MvMkTfQ5AAAAEoAAAAYGNtYXAADABGAAABjAAAACxnbHlmAAAAAAAAAbwAAAABaGVhZC2+tSIAAACsAAAANmhoZWEDIgEuAAAA5AAAACRobXR4AfQAAAAAAYgAAAAEbG9jYQAAAAAAAAG4AAAABG1heHAAAgACAAABCAAAACBuYW1lA4MLXQAAAcAAAAA+cG9zdAADAAAAAAIAAAAAIAABAAAAAQAArwiSrF8PPPUAAwPoAAAAAOdUOiEAAAAA51Q6IQAAAAAAAAAAAAAAAwACAAAAAAAAAAEAAAMg/zgAAAH0AAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAEAAAABAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAwH0AZAABQAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz8/PwAAAAAAAAMg/zgAAAMgAMgAAAAAAAAAAAAAAAAAAAAgAAAB9AAAAAAAAgAAAAMAAAAUAAMAAQAAABQABAAYAAAAAgACAAAAAP//AAD//wABAAAAAAAAAAAAAAAAAAIAHgADAAEECQABABIAAAADAAEECQACAA4AEgBTAGwAYQBiAFYAdQBvAHQAbwBSAGUAZwB1AGwAYQByAAAAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
const esa = (s) => [...s].filter((c) => c.length === 1).map((c) => c.charCodeAt(0).toString(16).padStart(4, "0")).join("");
function carattereVuoto(d) {
  const nome = (s) => d.newName(s), grezzo = Uint8Array.from(atob(VUOTO), (c) => c.charCodeAt(0));
  const descr = d.addObject({ Type: nome("FontDescriptor"), FontName: nome("SlabVuoto"), Flags: 5, FontBBox: [0, 0, 500, 1000], ItalicAngle: 0, Ascent: 800, Descent: -200, CapHeight: 800, StemV: 80, FontFile2: d.addStream(grezzo, { Length1: grezzo.length }) });
  const cid = d.addObject({ Type: nome("Font"), Subtype: nome("CIDFontType2"), BaseFont: nome("SlabVuoto"), CIDSystemInfo: { Registry: d.newString("Adobe"), Ordering: d.newString("Identity"), Supplement: 0 }, DW: 500, FontDescriptor: descr, CIDToGIDMap: d.addStream(new Uint8Array(131072), {}) });
  const uni = d.addStream("/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <0000> <FFFF> <0000> endbfrange endcmap CMapName currentdict /CMap defineresource pop end end", {});
  return d.addObject({ Type: nome("Font"), Subtype: nome("Type0"), BaseFont: nome("SlabVuoto"), Encoding: nome("Identity-H"), DescendantFonts: [cid], ToUnicode: uni });
}
const strato = (p) => { const c = p.get("Contents"); let r = null; if (c.isArray()) c.forEach((v) => { if (v.isStream() && !v.get("SlabOCR").isNull()) r = v; }); return r; };
/** La pagina ha già il nostro testo riconosciuto? */
export const haStrato = (d, i) => !!strato(d.findPage(i));
/** Firmato digitalmente o cifrato: riscriverlo rovinerebbe la firma o i permessi. */
export function intoccabile(d) { const t = d.getTrailer(), r = t.get("Root"), f = r.get("AcroForm"), s = f.isDictionary() ? f.get("SigFlags") : null; return !t.get("Encrypt").isNull() || !r.get("Perms").isNull() || !!(s && s.isNumber() && s.asNumber() & 1); }
/** C'è almeno una firma digitale già messa. */
export function haFirme(d) { const f = d.getTrailer().get("Root").get("AcroForm"); if (!f.isDictionary()) return false; const s = f.get("SigFlags"); return s.isNumber() && !!(s.asNumber() & 1); }
/** `pagine`: { numero: righe }, righe come le dà lib/lettura.js. Rileggere una pagina sostituisce il testo di prima. */
export function mettiTesto(mupdf, d, pagine) {
  const k = penna(mupdf, d); let car;
  for (const [i, righe] of Object.entries(pagine)) {
    const vecchio = strato(d.findPage(+i)); if (vecchio) vecchio.writeStream("\nQ\n"), vecchio.delete("SlabOCR"); // la "Q" chiude quella aperta prima della pagina
    k.scrivi(+i, (L, A) => righe.map((r) => r.map((z, n) => {
      const parole = z.p || (() => { const l = z.t.split(/\s+/).filter(Boolean), tot = k.largo(l.join(" "), 1) || 1; let x = 0; return l.map((t) => { const w = k.largo(t, 1), o = { t, x: z.x + (x / tot) * z.w, y: z.y, w: (w / tot) * z.w, h: z.h }; x += w + k.largo(" ", 1); return o; }); })();
      const c = Math.max(1, z.h * A * 0.82), y = A * (1 - z.y - z.h) + z.h * A * 0.2; // stessa base per tutta la riga: così si seleziona bene
      return parole.map((q, m) => { const e = esa(q.t); if (!e) return ""; const fine = m === parole.length - 1 && n === r.length - 1; return `${((100 * q.w * L) / ((e.length / 4) * 0.5 * c)).toFixed(2)} Tz 1 0 0 1 ${(q.x * L).toFixed(2)} ${y.toFixed(2)} Tm /SlabO ${c.toFixed(2)} Tf <${e}${fine ? "" : "0020"}> Tj`; }).join(" ");
    }).join(" ")).map((s) => `BT 3 Tr ${s} ET`).join("\n"), 1, [], { SlabOCR: true }, [["SlabO", (car ||= carattereVuoto(d))]]);
  }
  return { by: salva(d), pagine: d.countPages() };
}
/** Riquadri (in frazioni) dove compare `q`: prima la frase intera, se non c'è le singole parole. */
/** Le scritte aggiunte sopra la pagina (Markup di Apple, Annota, moduli compilati): non fanno parte del testo del PDF. Dall'alto in basso: [{ t, r, adesiva }]. */
export function scritteSopra(p) {
  const l = [], metti = (t, r, adesiva) => { if (t?.trim()) l.push({ t: t.replace(/\r\n?/g, "\n").trim(), r: [...r], adesiva }); };
  for (const a of p.getAnnotations()) try { const k = a.getType(); if (k === "FreeText" || k === "Text") metti(a.getContents(), a.getBounds(), k === "Text"); } catch {}
  try { for (const w of p.getWidgets()) if (/^(?:text|combobox|listbox)$/.test(w.getFieldType())) metti(w.getValue(), w.getBounds()); } catch {}
  return l.sort((a, b) => a.r[1] - b.r[1] || a.r[0] - b.r[0]);
}
/** Le stesse, pagina per pagina, come testo. */
export const testoSopra = (d) => Array.from({ length: d.countPages() }, (_, i) => { const p = d.loadPage(i), t = scritteSopra(p).map((x) => x.t).join("\n"); p.destroy(); return t; });
/** Unisce al testo di una pagina le scritte aggiunte sopra. */
export const conSopra = (t, sopra) => (sopra?.trim() ? `${t.trim()}${t.trim() ? "\n\n" : ""}${sopra}` : t);
export function trovaIn(p, q) {
  const c = []; let riga = 0, s = ""; const st = p.toStructuredText("preserve-whitespace"), b = p.getBounds(), L = b[2] - b[0], A = b[3] - b[1];
  st.walk({ onChar(t, o, f, g, z) { c.push({ riga, da: s.length, x0: Math.min(z[0], z[4]), y0: Math.min(z[1], z[3], z[5], z[7]), x1: Math.max(z[2], z[6]), y1: Math.max(z[1], z[3], z[5], z[7]) }); s += t; }, endLine() { c.push({ riga, da: s.length, vuoto: 1 }); s += " "; riga++; } }); st.destroy();
  const { s: t, da } = piatto(s), chi = piatto(q).s.trim(), out = []; if (!chi) return out;
  const di = []; c.forEach((z, i) => { di[z.da] = i; });
  const cerca = (k) => { for (let i = t.indexOf(k), n = 0; i >= 0 && n < 300; i = t.indexOf(k, i + k.length), n++) { const r = []; for (let j = i; j < i + k.length; j++) { const z = c[di[da[j]]]; if (!z || z.vuoto) continue; const u = r[r.length - 1]; if (u && u.riga === z.riga) { u.x0 = Math.min(u.x0, z.x0); u.x1 = Math.max(u.x1, z.x1); u.y0 = Math.min(u.y0, z.y0); u.y1 = Math.max(u.y1, z.y1); } else r.push({ ...z }); } if (r.length) out.push(r.map((u) => ({ x: (u.x0 - b[0]) / L, y: (u.y0 - b[1]) / A, w: (u.x1 - u.x0) / L, h: (u.y1 - u.y0) / A }))); } };
  cerca(chi); for (const a of scritteSopra(p)) if (piatto(a.t).s.includes(chi)) out.push([{ x: (a.r[0] - b[0]) / L, y: (a.r[1] - b[1]) / A, w: (a.r[2] - a.r[0]) / L, h: (a.r[3] - a.r[1]) / A }]);
  if (!out.length && chi.includes(" ")) chi.split(" ").forEach(cerca); return out;
}
/** Copia una pagina in fondo a `n`. La copia del motore lascia indietro le annotazioni: le riscrivo. */
const porta = (n, m, d, i) => { m.graftPage(-1, d, i); portaSegni(d.loadPage(i), n.loadPage(n.countPages() - 1), n); };
const nuovo = (mupdf, d, pagine) => { const n = new mupdf.PDFDocument(), m = n.newGraftMap(); for (const p of pagine) porta(n, m, d, p); return n; };
export const testoDi = (d) => { const t = []; for (let i = 0; i < d.countPages(); i++) t.push(d.loadPage(i).toStructuredText("preserve-whitespace").asText().trim()); return t; };

/** Ognuna riceve (mupdf, [documenti aperti], opzioni) e restituisce { file: [{by, pagine, nome?}] } oppure { testo }. */
export const OPERAZIONI = {
  /** `firme`: { pag, x, y (centro, in frazioni della pagina vista), w (frazione della larghezza), by (PNG) }. */
  Firma(m, [d], { firme }) {
    const k = penna(m, d);
    for (const i of new Set(firme.map((f) => f.pag))) {
      const l = firme.filter((f) => f.pag === i).map((f, j) => { const im = new m.Image(f.by); return { ...f, nome: "SlabI" + j, rif: d.addImage(im), alto: im.getHeight() / im.getWidth() }; });
      k.scrivi(i, (L, A) => l.map((f) => { const w = f.w * L, h = w * f.alto; return `q ${w} 0 0 ${h} ${f.x * L - w / 2} ${A * (1 - f.y) - h / 2} cm /${f.nome} Do Q`; }).join(" "), 1, l.map((f) => [f.nome, f.rif]));
    }
    return { file: [d] };
  },
  Unisci(m, ds) { const n = new m.PDFDocument(); for (const d of ds) { const g = n.newGraftMap(); for (let i = 0; i < d.countPages(); i++) porta(n, g, d, i); } return { file: [n] }; },
  Dividi(m, [d], { modo, intervalli }) { const t = d.countPages(); if (modo === "Intervallo") { if (!intervalli?.length || intervalli.some(([a, b]) => !(a >= 1 && b >= a && b <= t))) throw new Error(`Gli intervalli vanno da 1 a ${t}`); return { file: intervalli.map(([a, b]) => nuovo(m, d, Array.from({ length: b - a + 1 }, (_, j) => a - 1 + j))) }; } if (t < 2) throw new Error("Questo documento ha una pagina sola"); const k = modo === "A metà" ? Math.ceil(t / 2) : modo === "Ogni 2 pagine" ? 2 : 1, f = []; for (let i = 0; i < t; i += k) f.push(nuovo(m, d, Array.from({ length: Math.min(k, t - i) }, (_, j) => i + j))); return { file: f }; },
  "Estrai pagine"(m, [d], { pagine }) { return { file: [nuovo(m, d, pagine)] }; },
  "Elimina pagine"(m, [d], { pagine }) { const r = Array.from({ length: d.countPages() }, (_, i) => i).filter((i) => !pagine.includes(i)); if (!r.length) throw new Error("Deve restare almeno una pagina"); d.rearrangePages(r); return { file: [d] }; },
  Riordina(m, [d], { ordine }) { d.rearrangePages(ordine); return { file: [d] }; },
  Ruota(m, [d], { pagine, verso }) { const g = { "A destra": 90, "A sinistra": 270, Capovolgi: 180 }[verso]; for (const i of pagine) { const p = d.findPage(i); p.put("Rotate", (giro(p) + g) % 360); } return { file: [d] }; },
  "Numeri pagina"(m, [d], { dove, formato }) { const k = penna(m, d), t = d.countPages(); for (let i = 0; i < t; i++) { const s = formato === "1" ? `${i + 1}` : formato.startsWith("1 di") ? `${i + 1} di ${t}` : `Pagina ${i + 1}`; k.scrivi(i, (L, A) => { const w = k.largo(s, 10); return k.testo(s, dove === "In basso a destra" ? L - 36 - w : (L - w) / 2, dove === "In alto" ? A - 30 : 22, 10); }); } return { file: [d] }; },
  Filigrana(m, [d], { scritta, trasparenza, direzione }) { if (!scritta) throw new Error("Scrivi il testo della filigrana"); const k = penna(m, d); for (let i = 0; i < d.countPages(); i++) k.scrivi(i, (L, A) => { const a = direzione === "Diagonale" ? Math.atan2(A, L) : 0, c = Math.min(110, ((a ? Math.hypot(L, A) : L) * 0.62) / k.largo(scritta, 1)), w = k.largo(scritta, c), co = Math.cos(a), si = Math.sin(a), h = c * 0.35; return k.testo(scritta, L / 2 - (w / 2) * co + h * si, A / 2 - (w / 2) * si - h * co, c, "0.45 0.48 0.55", `${co} ${si} ${-si} ${co}`); }, 1 - trasparenza / 100); return { file: [d] }; },
  Intestazioni(m, [d], { alto, basso, data }) { const g = data ? new Date().toLocaleDateString("it-IT") : ""; if (!alto && !basso && !g) throw new Error("Scrivi almeno un testo"); const k = penna(m, d); for (let i = 0; i < d.countPages(); i++) k.scrivi(i, (L, A) => (alto ? k.testo(alto, 36, A - 28, 10) : "") + " " + (basso ? k.testo(basso, 36, 20, 10) : "") + " " + (g ? k.testo(g, L - 36 - k.largo(g, 10), A - 28, 10) : "")); return { file: [d] }; },
  Ritaglia(m, [d], { mm }) { const x = (mm * 72) / 25.4; for (let i = 0; i < d.countPages(); i++) { const p = d.findPage(i), [a, b, c, e] = riquadro(p); if (c - a - 2 * x < 40 || e - b - 2 * x < 40) throw new Error("Il margine è troppo grande per questa pagina"); p.put("CropBox", [a + x, b + x, c - x, e - x]); } return { file: [d] }; },
  Password(m, [d], { pw }) { if (/[,\s]/.test(pw)) throw new Error("Usa una password senza virgole e senza spazi"); const n = d.countPages(); return { file: [{ by: salva(d, `garbage=2,compress,encrypt=aes-256,user-password=${pw},owner-password=${pw}`), pagine: n }] }; },
  Sblocca(m, [d]) { const n = d.countPages(); return { file: [{ by: salva(d, "garbage=2,compress,decrypt=yes"), pagine: n }] }; },
  Ripara(m, [d]) { return { file: [d], info: d.wasRepaired() ? "Il file era danneggiato: ho ricostruito quello che si poteva" : "Non ho trovato danni: ho comunque riscritto il file da zero" }; },
  "Estrai testo"(m, [d]) { const sopra = testoSopra(d), t = testoDi(d).map((x, i) => conSopra(x, sopra[i])); if (!t.join("").trim()) throw new Error("In questo PDF non c'è testo: usa prima Riconosci testo"); return { testo: t.map((x, i) => (t.length > 1 ? `Pagina ${i + 1}\n\n${x}` : x)).join("\n\n\n") }; },
  Proprietà(m, [d], { titolo, autore, pulisci }) { if (pulisci) { const t = d.getTrailer(); t.delete("Info"); t.get("Root").delete("Metadata"); } d.setMetaData("info:Title", titolo || ""); d.setMetaData("info:Author", autore || ""); return { file: [d] }; },
};
export function esegui(mupdf, nome, docs, opz) {
  const r = OPERAZIONI[nome](mupdf, docs, opz || {});
  if (r.file) r.file = r.file.map((f) => (f.by ? f : { by: salva(f), pagine: f.countPages() }));
  return r;
}
/** Ricomprime le foto dentro il PDF. `inJpeg(rgb, w, h, lato, qualità)` arriva da fuori (nel worker usa un canvas). */
export async function comprimi(mupdf, d, livello, inJpeg) {
  const { lato, q } = { Poco: { lato: 2400, q: 0.78 }, Medio: { lato: 1700, q: 0.62 }, Molto: { lato: 1200, q: 0.45 } }[livello];
  let fatte = 0; const n = d.countObjects();
  for (let i = 1; i < n; i++) {
    const o = d.newIndirect(i); if (!o.isStream() || o.get("Subtype").asName?.() !== "Image") continue;
    const bpc = o.get("BitsPerComponent"); if (o.get("ImageMask").valueOf() === true || (bpc.isNumber() && bpc.asNumber() === 1) || !o.get("Decode").isNull() || o.get("Mask").isArray()) continue;
    try {
      const im = d.loadImage(o), w = im.getWidth(), h = im.getHeight(), prima = o.readRawStream().getLength(); if (w * h < 40000) continue;
      let px = im.toPixmap(); const cs = px.getColorSpace(); if (!cs || !cs.isRGB() || px.getAlpha()) px = px.convertToColorSpace(mupdf.ColorSpace.DeviceRGB, false);
      const j = await inJpeg(px, lato, q); px.destroy?.(); im.destroy?.();
      if (j.by.length < prima * 0.92) { for (const k of ["DecodeParms", "Intent"]) o.delete(k); o.put("Width", j.w); o.put("Height", j.h); o.put("BitsPerComponent", 8); o.put("ColorSpace", d.newName("DeviceRGB")); o.writeRawStream(j.by); o.put("Filter", d.newName("DCTDecode")); fatte++; }
    } catch { /* immagine particolare: resta com'è */ }
  }
  try { d.subsetFonts(); } catch {}
  return { by: salva(d, "garbage=4,compress,compress-fonts,compress-images"), pagine: d.countPages(), fatte };
}
