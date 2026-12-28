// Caratteri per scrivere sui PDF: gli stessi nell'anteprima (CSS) e nel file (incorporati). Misure in frazioni del corpo.
// `su` e `giu`: quanto il carattere sale e scende rispetto alla base; servono a mettere le righe dove le mette il browser.
const T4 = ["R", "B", "I", "BI"], RB = ["R", "B", "R", "B"], R1 = ["R", "R", "R", "R"]; // stili che il carattere ha davvero
/** `g`: gruppo nella lista; `come`: il carattere di Pages a cui somiglia. */
const lib = (g, nome, su, giu, file, come, coda = "sans-serif") => ({ g, css: `${nome.includes(" ") ? `"${nome}"` : nome}, ${coda}`, su, giu, file, come, ...(file[2] === "R" && { dritto: true }), ...(file[1] === "R" && { piatto: true }) });
const S = "Senza grazie", C = "Con grazie", M = "A mano", D = "Da titolo", W = "Da scrivere";
export const FONT = {
  Arial: { g: S, come: "Helvetica", css: "Arial, Helvetica, sans-serif", su: 0.905, giu: 0.212, dentro: ["Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"] },
  Carlito: lib(S, "Carlito", 0.952, 0.269, T4, "Calibri"),
  Inter: lib(S, "Inter", 0.969, 0.241, T4, "San Francisco"),
  Nunito: lib(S, "Nunito", 1.011, 0.353, T4, "Avenir"),
  Jost: lib(S, "Jost", 1.07, 0.375, T4, "Futura"),
  Cabin: lib(S, "Cabin", 0.965, 0.25, T4, "Gill Sans"),
  "Open Sans": lib(S, "Open Sans", 1.069, 0.293, T4, "Verdana"),
  Montserrat: lib(S, "Montserrat", 0.968, 0.251, T4, "Gotham"),
  Times: { g: C, css: '"Times New Roman", Times, serif', su: 0.891, giu: 0.216, dentro: ["Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"] },
  Caladea: lib(C, "Caladea", 0.9, 0.25, T4, "Cambria", "serif"),
  Gelasio: lib(C, "Gelasio", 0.928, 0.342, T4, "Georgia", "serif"),
  "Libre Baskerville": lib(C, "Libre Baskerville", 0.97, 0.27, T4, "Baskerville", "serif"),
  "EB Garamond": lib(C, "EB Garamond", 1.007, 0.298, T4, "Garamond", "serif"),
  "Playfair Display": lib(C, "Playfair Display", 1.082, 0.251, T4, "Didot", "serif"),
  Lora: lib(C, "Lora", 1.006, 0.274, T4, "Charter", "serif"),
  Caveat: lib(M, "Caveat", 0.96, 0.3, RB, "Bradley Hand", "cursive"),
  "Dancing Script": lib(M, "Dancing Script", 0.92, 0.28, RB, "Snell Roundhand", "cursive"),
  "Great Vibes": lib(M, "Great Vibes", 0.851, 0.401, R1, "Zapfino", "cursive"),
  Kalam: lib(M, "Kalam", 1.063, 0.531, RB, "Noteworthy", "cursive"),
  "Patrick Hand": lib(M, "Patrick Hand", 1.042, 0.312, R1, "Chalkboard", "cursive"),
  "Permanent Marker": lib(M, "Permanent Marker", 1.109, 0.317, R1, "Marker Felt", "cursive"),
  Anton: lib(D, "Anton", 1.176, 0.329, R1, "Impact"),
  Oswald: lib(D, "Oswald", 1.193, 0.289, RB, "DIN Condensed"),
  Cinzel: lib(D, "Cinzel", 0.976, 0.372, RB, "Copperplate", "serif"),
  Courier: { g: W, css: '"Courier New", Courier, monospace', su: 0.833, giu: 0.3, dentro: ["Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique"] },
  "Special Elite": lib(W, "Special Elite", 0.703, 0.297, R1, "American Typewriter", "serif"),
};
/** Nome senza spazi: così si chiamano i file. */
export const senza = (n) => n.replace(/ /g, "");
/** I quattro file (normale, grassetto, corsivo, tutti e due) di un carattere; dove uno stile manca si ripete quello che c'è. */
export const quattro = (n) => FONT[n]?.file?.map((s) => `${senza(n)}-${s}`) || null;
/* ---- caratteri importati dall'utente: { nome, su, giu, file: { R, B?, I?, BI? } } ---- */
export const miei = new Map(); // nome del file -> byte
export function registra(r) {
  const f = r.file, file = T4.map((s) => (f[s] ? s : s === "BI" && f.B ? "B" : s === "BI" && f.I ? "I" : "R"));
  FONT[r.nome] = { g: "I tuoi", mio: true, css: `"${r.nome}", sans-serif`, su: r.su, giu: r.giu, file, ...(!f.I && { dritto: true }), ...(!f.B && { piatto: true }) };
  for (const s of T4) if (f[s]) miei.set(`${senza(r.nome)}-${s}`, f[s]);
}
export function togli(nome) { if (!FONT[nome]?.mio) return; for (const s of T4) miei.delete(`${senza(nome)}-${s}`); delete FONT[nome]; }
/** Famiglia, stile e misure da un file .ttf o .otf. */
export function leggiFont(by) {
  const v = new DataView(by.buffer, by.byteOffset, by.byteLength), tag = (p) => String.fromCharCode(...by.subarray(p, p + 4)), u16 = (p) => v.getUint16(p), inizio = by.length > 12 ? tag(0) : "";
  if (inizio === "ttcf") throw new Error("è una raccolta .ttc, serve un .ttf o .otf");
  if (!["\0\x01\0\0", "OTTO", "true"].includes(inizio)) throw new Error("non è un .ttf o .otf");
  const tav = {}; for (let i = 0; i < u16(4); i++) tav[tag(12 + 16 * i)] = v.getUint32(20 + 16 * i);
  if (!tav.name || !tav.head || !tav.hhea) throw new Error("file incompleto");
  const nomi = {}, n = tav.name, testi = n + u16(n + 4);
  for (let i = 0; i < u16(n + 2); i++) {
    const p = n + 6 + 12 * i, piat = u16(p), id = u16(p + 6), lungo = u16(p + 8), da = testi + u16(p + 10); if (id !== 1 && id !== 2) continue;
    if (piat === 1 && nomi[id]) continue; // il nome per Windows (UTF-16) vale di più di quello per Mac
    let s = ""; if (piat === 1) s = String.fromCharCode(...by.subarray(da, da + lungo)); else for (let j = 0; j + 1 < lungo; j += 2) s += String.fromCharCode(u16(da + j));
    nomi[id] = s;
  }
  const famiglia = (nomi[1] || "").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/ +/g, " ").trim().slice(0, 40); if (!famiglia) throw new Error("manca il nome del carattere");
  const stile = (nomi[2] || "").toLowerCase(), b = /bold/.test(stile), i = /italic|oblique/.test(stile), em = u16(tav.head + 18) || 1000;
  return { famiglia, stile: b && i ? "BI" : b ? "B" : i ? "I" : "R", su: +(v.getInt16(tav.hhea + 4) / em).toFixed(3), giu: +(-v.getInt16(tav.hhea + 6) / em).toFixed(3) };
}
export const INTERLINEA = 1.2;
const font = (o) => FONT[o.f] || FONT.Arial, quale = (o) => (o.b ? 1 : 0) + (o.i ? 2 : 0);
/** Dove cade la base della riga `n` (da 0), partendo dall'alto del testo. */
export const base = (o, n = 0) => o.corpo * (INTERLINEA * (n + 0.5) + (font(o).su - font(o).giu) / 2);
/** Il file che serve per questo testo, o null se il carattere è già dentro MuPDF. */
export const fileDi = (o) => (font(o).file ? quattro(o.f)[quale(o)] : null);
export const FILE = Object.keys(FONT).flatMap((n) => [...new Set(quattro(n) || [])]); // solo quelli dell'app: si calcola prima di ogni importazione
export const righe = (t) => t.split(/\r\n|\r|\n/);
const n2 = (v) => +v.toFixed(3), esa = (g) => g.toString(16).padStart(4, "0");

/** Disegna il testo nell'aspetto (Form) di un'annotazione, col carattere incorporato (solo le lettere usate). `m`: verso della pagina. */
export function disegnaTesto(mupdf, d, aspetto, o, file, m) {
  const T = new mupdf.PDFDocument(), fonti = [], nuovo = (f) => { const x = { f, gl: new Map(), nome: "F" + fonti.length }; fonti.push(x); return x; };
  const k = fileDi(o), by = k && file?.[k], primo = nuovo(by ? new mupdf.Font(k, by) : new mupdf.Font((font(o).dentro || FONT.Arial.dentro)[quale(o)])); let scorta, simboli;
  const glifo = (ch) => { const u = ch.codePointAt(0); for (const c of [() => primo, () => (scorta ||= nuovo(new mupdf.Font(FONT.Arial.dentro[quale(o)]))), () => (simboli ||= nuovo(new mupdf.Font("ZapfDingbats")))]) { const x = c(), g = x.f.encodeCharacter(u); if (g > 0) return { x, g, w: x.f.advanceGlyph(g, 0) }; } const g = primo.f.encodeCharacter(63); return { x: primo, g, w: primo.f.advanceGlyph(g, 0) }; };
  const W = o.r[2] - o.r[0], H = o.r[3] - o.r[1], out = [`${o.c.map(n2).join(" ")} rg`];
  righe(o.txt).forEach((t, n) => {
    const l = [...t.replace(/\t/g, "  ")].filter((c) => c >= " " && c !== "\ufe0f").map(glifo); if (!l.length) return; const w = l.reduce((a, z) => a + z.w, 0) * o.corpo, x0 = o.a === "c" ? (W - w) / 2 : o.a === "d" ? W - w : 0, y = H - base(o, n); let x = x0;
    for (let i = 0; i < l.length; ) { let j = i, s = "", q = 0; while (j < l.length && l[j].x === l[i].x) { s += esa(l[j].g); q += l[j].w; j++; } out.push(`BT /${l[i].x.nome} ${n2(o.corpo)} Tf 1 0 0 1 ${n2(x)} ${n2(y)} Tm <${s}> Tj ET`); x += q * o.corpo; i = j; }
    if (o.u) out.push(`${n2(x0)} ${n2(y - o.corpo * 0.13)} ${n2(w)} ${n2(Math.max(0.5, o.corpo * 0.06))} re f`);
  });
  // il carattere si riduce in un documento a parte: quelli già presenti nel PDF non si toccano
  const F = {}; for (const x of fonti) F[x.nome] = T.addFont(x.f); const res = T.addObject({ Font: F }); T.insertPage(-1, T.addPage([0, 0, W, H], 0, res, out.join("\n"))); try { T.subsetFonts(); } catch {}
  const R = d.graftObject(res); T.destroy();
  // si riscrive l'aspetto che MuPDF ha già creato: un oggetto nuovo si perderebbe quando il PDF viene salvato compatto
  aspetto.put("BBox", d.newArray()); [0, 0, n2(W), n2(H)].forEach((v) => aspetto.get("BBox").push(v)); aspetto.put("Matrix", d.newArray()); [m[0], m[1], m[2], m[3], 0, 0].forEach((v) => aspetto.get("Matrix").push(v));
  aspetto.put("Resources", R); aspetto.writeStream(out.join("\n"));
}
