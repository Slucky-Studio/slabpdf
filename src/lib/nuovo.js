// Documento scritto nell'app: dalle righe dell'editor al PDF (stessa impaginazione di Word in PDF) e al Markdown.
// Una riga: { k: "p"|"h1"|"h2"|"ul"|"ol", al: "left"|"center"|"right"|"justify", r: [{ s, f, c (punti), b, i, u, col "RRGGBB" }] }
import { penna } from "./penna.js"; import { stendi, impagina } from "./impagina.js";
export const CORPO = { p: 12, h1: 20, h2: 15, ul: 12, ol: 12 };
const FAM = { Arial: "Helvetica", Times: "Times", Courier: "Courier" }, W = 595, H = 842, M = 56;
/** Numero di ogni riga degli elenchi numerati: ricomincia quando l'elenco si interrompe. */
/** La tabulazione dell'editor: otto spazi di Arial 12 (misura predefinita del browser). */
const TAB = 8 * 0.278 * 12;
const numeri = (righe) => { let n = 0; return righe.map((x) => (n = x.k === "ol" ? n + 1 : 0)); };
export function nuovoInPdf(mupdf, righe, file, titolo) {
  const k = penna(mupdf, file), n = numeri(righe);
  const stile = (z, c) => ({ fam: FAM[z.f] || z.f || "Helvetica", b: !!z.b, i: !!z.i, u: !!z.u, c: z.c || c, col: z.col || "000000", ba: false, ev: null, sp: 0, su: 0 });
  const blocchi = righe.map((x, q) => {
    const c = CORPO[x.k] || 12, pezzi = x.r.filter((z) => z.s).flatMap((z) => { const st = stile(z, c); return z.s.split("\t").flatMap((s, j) => [...(j ? [{ t: "tab", st }] : []), ...(s ? [{ t: "testo", s, st }] : [])]); }), st = pezzi[0]?.st || stile(x.r[0] || {}, c), lista = x.k === "ul" || x.k === "ol", testa = x.k === "h1" || x.k === "h2";
    return { pezzi, st, al: x.al === "justify" ? "both" : x.al || "left", ind: lista ? { sx: 24, prima: -18 } : {}, tab: Array.from({ length: 19 }, (_, i) => ({ x: (lista ? 24 : 0) + (i + 1) * TAB, al: "left" })), ...(lista && { lista: { s: x.k === "ul" ? "•" : n[q] + ".", st: { ...st, b: false, i: false, u: false }, dopo: "tab" } }), prima: testa && q ? 8 : 0, dopo: testa ? 4 : 0, colProssimo: testa };
  });
  let g; impagina(stendi(k, blocchi, W - 2 * M), { nuova: () => ((g = k.pagina(W, H)), { g, x: M, su: M, giu: H - M }) });
  return k.fine({ titolo });
}
export function inMarkdown(righe) {
  const n = numeri(righe), out = []; let prima = "";
  righe.forEach((x, q) => {
    const testa = x.k === "h1" || x.k === "h2", pezzi = [];
    for (const z of x.r) { const u = pezzi.at(-1), b = !testa && !!z.b, i = !!z.i; if (u && u.b === b && u.i === i) u.s += z.s; else pezzi.push({ s: z.s, b, i }); } // stili uguali di seguito: un segno solo
    const t = pezzi.map(({ s, b, i }) => { const [, a, m, f] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), v = (b ? "**" : "") + (i ? "*" : ""); return m ? a + v + m + [...v].reverse().join("") + f : s; }).join("").trim();
    if (!t) return;
    const segno = { h1: "# ", h2: "## ", ul: "- ", ol: n[q] + ". " }[x.k] || "", lista = x.k === "ul" || x.k === "ol";
    if (out.length) out.push(lista && prima === x.k ? "\n" : "\n\n"); out.push(segno + t); prima = x.k;
  });
  return out.join("") + "\n";
}
