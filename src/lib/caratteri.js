// Caratteri per scrivere sui PDF: gli stessi nell'anteprima (CSS) e nel file (incorporati). Misure in frazioni del corpo.
// `su` e `giu`: quanto il carattere sale e scende rispetto alla base; servono a mettere le righe dove le mette il browser.
export const FONT = {
  Arial: { css: "Arial, Helvetica, sans-serif", su: 0.905, giu: 0.212, dentro: ["Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"] },
  Times: { css: '"Times New Roman", Times, serif', su: 0.891, giu: 0.216, dentro: ["Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"] },
  Courier: { css: '"Courier New", Courier, monospace', su: 0.833, giu: 0.3, dentro: ["Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique"] },
  Carlito: { css: "Carlito, Calibri, sans-serif", su: 0.952, giu: 0.269, file: ["R", "B", "I", "BI"] },
  Caladea: { css: "Caladea, Cambria, serif", su: 0.9, giu: 0.25, file: ["R", "B", "I", "BI"] },
  Montserrat: { css: "Montserrat, sans-serif", su: 0.968, giu: 0.251, file: ["R", "B", "I", "BI"] },
  Lora: { css: "Lora, serif", su: 1.006, giu: 0.274, file: ["R", "B", "I", "BI"] },
  Caveat: { css: "Caveat, cursive", su: 0.96, giu: 0.3, file: ["R", "B", "R", "B"], dritto: true }, // non ha il corsivo: è già scritto a mano
};
export const INTERLINEA = 1.2;
const font = (o) => FONT[o.f] || FONT.Arial, quale = (o) => (o.b ? 1 : 0) + (o.i ? 2 : 0);
/** Dove cade la base della riga `n` (da 0), partendo dall'alto del testo. */
export const base = (o, n = 0) => o.corpo * (INTERLINEA * (n + 0.5) + (font(o).su - font(o).giu) / 2);
/** Il file che serve per questo testo, o null se il carattere è già dentro MuPDF. */
export const fileDi = (o) => (font(o).file ? `${o.f}-${font(o).file[quale(o)]}` : null);
export const FILE = Object.entries(FONT).flatMap(([n, f]) => (f.file ? [...new Set(f.file)].map((s) => `${n}-${s}`) : []));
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
