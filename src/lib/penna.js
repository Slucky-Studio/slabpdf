import { FONT, senza } from "./caratteri.js";
// Scrive un PDF nuovo con caratteri incorporati. Misure in punti, y dall'alto verso il basso.
/** File dei caratteri: Carlito ha le misure di Calibri, Caladea quelle di Cambria. Arial, Times e Courier sono già dentro MuPDF. */
export const CARATTERI = ["Carlito-R", "Carlito-B", "Carlito-I", "Carlito-BI", "Caladea-R", "Caladea-B", "Caladea-I", "Caladea-BI"];
const DENTRO = { Helvetica: ["Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"], Times: ["Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"], Courier: ["Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique"] };
const FORMA = { Carlito: [0.952, 0.269], Caladea: [0.95, 0.222], Helvetica: [0.922, 0.228], Times: [0.912, 0.237], Courier: [0.833, 0.3] }; // sopra e sotto la base, compreso lo spazio fra le righe di Word
export function famiglia(nome = "") {
  const n = nome.toLowerCase();
  if (/courier|consol|mono|menlo|cascadia/.test(n)) return "Courier";
  if (/calibri|carlito|aptos|segoe|corbel|candara|gill|optima|lato/.test(n)) return "Carlito";
  if (/cambria|caladea|georgia|constantia|charter/.test(n)) return "Caladea";
  if (/times|garamond|palatino|book antiqua|bookman|century|baskerville|minion|roman|serif/.test(n) && !/sans|century gothic/.test(n)) return "Times";
  return "Helvetica";
}
const RIMPIAZZI = { "\uf0b7": "•", "\uf0a7": "▪", "\uf0d8": "›", "\uf0fc": "✔", "\uf0a8": "□", "\uf06f": "□", "\uf0fe": "✔", "\uf02d": "–", "\u2011": "-", "\u00ad": "", "\u200b": "", "\ufeff": "", "\u2022": "•", "☐": "□", "☑": "✔", "☒": "✘", "\u2002": " ", "\u2003": " ", "\u2009": " ", "\u202f": "\u00a0", "→": "→", "➢": "›", "●": "•", "◦": "o", "○": "o", "\ue000": "" };
export function penna(mupdf, file) {
  const d = new mupdf.PDFDocument(), res = d.addObject({ Font: {}, XObject: {} }), car = new Map(), pagine = [], img = new Map(), n2 = (v) => +v.toFixed(2);
  let assenti = 0;
  const carattere = (fam, b, i) => {
    const k = fam + (b ? "B" : "") + (i ? "I" : ""); let c = car.get(k); if (c) return c;
    let fo; if (DENTRO[fam]) fo = new mupdf.Font(DENTRO[fam][(b ? 1 : 0) + (i ? 2 : 0)]); else if (fam === "Simboli") fo = new mupdf.Font("Symbol"); else if (fam === "Segni") fo = new mupdf.Font("ZapfDingbats"); else { const by = file[`${senza(fam)}-${(b ? "B" : "") + (i ? "I" : "") || "R"}`]; if (!by) return carattere("Helvetica", b, i); fo = new mupdf.Font(fam, by); }
    const vuoto = fo.encodeCharacter(32), gl = new Map();
    c = { nome: "F" + car.size, fo, rif: null, glifo(ch) { let g = gl.get(ch); if (g === undefined) { const id = fo.encodeCharacter(ch.codePointAt(0)); gl.set(ch, (g = !id || (id === vuoto && ch !== " " && ch !== "\u00a0") ? null : { id: id.toString(16).padStart(4, "0"), w: fo.advanceGlyph(id, 0) })); } return g; } };
    car.set(k, c); return c;
  };
  /** Divide il testo in tratti con lo stesso carattere: dove manca un segno si prova con gli altri. */
  const tratti = (s, st) => {
    const out = []; let u;
    for (let ch of s) {
      ch = RIMPIAZZI[ch] ?? ch; if (!ch || ch < " ") continue; let c, g;
      for (const [fa, b, i] of [[st.fam, st.b, st.i], ["Carlito", st.b, st.i], ["Helvetica", st.b, st.i], ["Simboli"], ["Segni"]]) { c = carattere(fa, b, i); if ((g = c.glifo(ch))) break; }
      if (!g) { assenti++; c = carattere(st.fam, st.b, st.i); g = c.glifo("?"); }
      if (u?.c !== c) out.push((u = { c, e: "", w: 0, n: 0 })); u.e += g.id; u.w += g.w; u.n++;
    }
    return out;
  };
  const memo = new Map();
  const largo = (s, st) => { const k = st.fam + (st.b ? 1 : 0) + (st.i ? 1 : 0) + s; let w = memo.get(k); if (w === undefined) memo.set(k, (w = tratti(s, st).reduce((a, t) => a + t.w, 0))); return w * st.c + (st.sp || 0) * s.length; };
  const rgb = (h) => [0, 2, 4].map((i) => n2(parseInt(h.slice(i, i + 2), 16) / 255) || 0).join(" ");
  const K = {
    d, largo, get assenti() { return assenti; }, get pagine() { return pagine.length; },
    /** sopra e sotto la base */
    forma: (st) => (FORMA[st.fam] || [FONT[st.fam]?.su || 0.92, FONT[st.fam]?.giu || 0.25]).map((x) => x * st.c),
    pagina(w, h) { const g = { w, h, s: [], link: [] }; pagine.push(g); return g; },
    testo(g, s, x, y, st) {
      const l = tratti(s, st); if (!l.length) return; let q = x; const Y = n2(g.h - y + (st.su || 0));
      if (l.some((t) => t.n)) g.s.push(`BT ${rgb(st.col || "000000")} rg ${st.sp ? n2(st.sp) + " Tc" : "0 Tc"} ${l.map((t) => { if (!t.c.rif) res.get("Font").put(t.c.nome, (t.c.rif = d.addFont(t.c.fo))); const z = `/${t.c.nome} ${n2(st.c)} Tf 1 0 0 1 ${n2(q)} ${Y} Tm <${t.e}> Tj`; q += t.w * st.c + (st.sp || 0) * t.n; return z; }).join(" ")} ET`);
    },
    riga(g, x0, y0, x1, y1, sp = 0.5, col = "000000", tipo) { g.s.push(`q ${rgb(col)} RG ${n2(sp)} w ${tipo === "dashed" ? "[3 2] 0 d " : tipo === "dotted" ? `[${n2(sp)} ${n2(sp * 2)}] 0 d ` : ""}${n2(x0)} ${n2(g.h - y0)} m ${n2(x1)} ${n2(g.h - y1)} l S Q`); },
    fondo(g, x, y, w, h, col) { if (w > 0 && h > 0) g.s.push(`${rgb(col)} rg ${n2(x)} ${n2(g.h - y - h)} ${n2(w)} ${n2(h)} re f`); },
    ritaglia(g, x, y, w, h, fai) { g.s.push(`q ${n2(x)} ${n2(g.h - y - h)} ${n2(w)} ${n2(h)} re W n`); fai(); g.s.push("Q"); },
    /** Registra un'immagine; null se il formato non si può disegnare (EMF, WMF, SVG). */
    immagine(k, by) { if (!img.has(k)) { let v = null; try { const im = new mupdf.Image(by), w = im.getWidth(), h = im.getHeight(); if (w * h > 60e6) throw new Error("grande"); v = { nome: "I" + img.size, w, h }; res.get("XObject").put(v.nome, d.addImage(im)); } catch { v = null; } img.set(k, v); } return img.get(k); },
    figura(g, im, x, y, w, h, giro = 0) { if (!giro) return g.s.push(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(g.h - y - h)} cm /${im.nome} Do Q`); const a = (-giro * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); g.s.push(`q ${c.toFixed(5)} ${s.toFixed(5)} ${(-s).toFixed(5)} ${c.toFixed(5)} ${n2(x + w / 2)} ${n2(g.h - y - h / 2)} cm ${n2(w)} 0 0 ${n2(h)} ${n2(-w / 2)} ${n2(-h / 2)} cm /${im.nome} Do Q`); },
    fine({ titolo, autore } = {}) {
      for (const g of pagine) d.insertPage(-1, d.addPage([0, 0, n2(g.w), n2(g.h)], 0, res, g.s.join("\n")));
      pagine.forEach((g, i) => { if (!g.link.length) return; const p = d.loadPage(i); for (const [x, y, w, h, u] of g.link) try { p.createLink([x, y, x + w, y + h], u); } catch {} });
      if (titolo) d.setMetaData("info:Title", titolo); if (autore) d.setMetaData("info:Author", autore);
      try { d.subsetFonts(); } catch {}
      const n = pagine.length, by = d.saveToBuffer("garbage=3,compress").asUint8Array().slice(); d.destroy(); return { by, pagine: n };
    },
  };
  return K;
}
