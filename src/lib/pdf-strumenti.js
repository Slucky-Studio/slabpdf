// Operazioni sui PDF. Riceve `mupdf` da fuori: funziona nel worker e nei test.
export function apri(mupdf, by, pw) {
  const illeggibile = () => new Error("Questo file non è un PDF leggibile"); let d;
  try { d = mupdf.Document.openDocument(by, "application/pdf"); } catch { throw illeggibile(); }
  if (d.needsPassword() && !(pw && d.authenticatePassword(pw) > 0)) { d.destroy?.(); throw new Error(pw ? "PASSWORD_SBAGLIATA" : "PASSWORD"); }
  if (!d.isPDF() || d.countPages() < 1) throw illeggibile();
  return d;
}
const salva = (d, opz = "garbage=3,compress") => d.saveToBuffer(opz).asUint8Array().slice();
const riquadro = (p) => { const l = (o) => { const a = o && o.isArray() ? [0, 1, 2, 3].map((i) => o.get(i).asNumber()) : null; return a && [Math.min(a[0], a[2]), Math.min(a[1], a[3]), Math.max(a[0], a[2]), Math.max(a[1], a[3])]; }; const m = l(p.getInheritable("MediaBox")) || [0, 0, 595, 842], c = l(p.getInheritable("CropBox")); return c ? [Math.max(m[0], c[0]), Math.max(m[1], c[1]), Math.min(m[2], c[2]), Math.min(m[3], c[3])] : m; };
const giro = (p) => { const r = p.getInheritable("Rotate"); return (((r.isNumber() ? r.asNumber() : 0) % 360) + 360) % 360; };
const WIN = { "€": 128, "‚": 130, "„": 132, "…": 133, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151 };
const codifica = (s) => [...s].map((c) => { const n = WIN[c] || c.codePointAt(0); return n < 256 ? "\\" + n.toString(8).padStart(3, "0") : "?"; }).join("");
function penna(mupdf, d) {
  const f = new mupdf.Font("Helvetica"), rif = d.addSimpleFont(f, "Latin"), gs = {};
  return {
    largo: (s, c) => [...s].reduce((t, k) => t + f.advanceGlyph(f.encodeCharacter(k.codePointAt(0)), 0), 0) * c,
    /** Scrive sopra la pagina i, in coordinate di come la si vede (anche se è ruotata). */
    scrivi(i, crea, alfa = 1, immagini = []) {
      const p = d.findPage(i), [x0, y0, x1, y1] = riquadro(p), r = giro(p), L = r % 180 ? y1 - y0 : x1 - x0, A = r % 180 ? x1 - x0 : y1 - y0;
      const m = { 0: [1, 0, 0, 1, x0, y0], 90: [0, 1, -1, 0, x1, y0], 180: [-1, 0, 0, -1, x1, y1], 270: [0, -1, 1, 0, x0, y1] }[r];
      const vecchie = p.getInheritable("Resources"), ris = d.newDictionary(); // copia: le risorse possono essere condivise fra pagine
      if (vecchie.isDictionary()) vecchie.forEach((v, k) => ris.put(k, v));
      for (const [tipo, nome, val] of [["Font", "SlabF", rif], ["ExtGState", "SlabG" + Math.round(alfa * 100), (gs[alfa] ||= d.addObject({ ca: alfa, CA: alfa }))]]) { const n = d.newDictionary(), o = ris.get(tipo); if (o.isDictionary()) o.forEach((v, k) => n.put(k, v)); n.put(nome, val); ris.put(tipo, n); }
      if (immagini.length) { const n = d.newDictionary(), o = ris.get("XObject"); if (o.isDictionary()) o.forEach((v, k) => n.put(k, v)); for (const [nome, val] of immagini) n.put(nome, val); ris.put("XObject", n); }
      p.put("Resources", ris);
      const c = p.get("Contents"), a = d.newArray(); a.push(d.addStream("q\n", {}));
      if (c.isArray()) c.forEach((v) => a.push(v)); else if (!c.isNull()) a.push(c);
      a.push(d.addStream(`\nQ q ${m.join(" ")} cm /SlabG${Math.round(alfa * 100)} gs ${crea(L, A)} Q\n`, {})); p.put("Contents", a);
    },
    testo: (s, x, y, c, col = "0.1 0.1 0.12", mat) => `BT ${col} rg /SlabF ${c} Tf ${mat || "1 0 0 1"} ${x} ${y} Tm (${codifica(s)}) Tj ET`,
  };
}
const nuovo = (mupdf, d, pagine) => { const n = new mupdf.PDFDocument(), m = n.newGraftMap(); for (const p of pagine) m.graftPage(-1, d, p); return n; };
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
  Unisci(m, ds) { const n = new m.PDFDocument(); for (const d of ds) { const g = n.newGraftMap(); for (let i = 0; i < d.countPages(); i++) g.graftPage(-1, d, i); } return { file: [n] }; },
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
  "Estrai testo"(m, [d]) { const t = testoDi(d); if (!t.join("").trim()) throw new Error("In questo PDF non c'è testo: è una scansione. La lettura del testo arriva con una prossima versione"); return { testo: t.map((x, i) => (t.length > 1 ? `Pagina ${i + 1}\n\n${x}` : x)).join("\n\n\n") }; },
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
