// Pezzi comuni ai file di Office: zip, XML (nei worker DOMParser non c'è), relazioni, colori del tema.
import { unzipSync, strFromU8 } from "fflate";
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const pulito = (s) => (s.includes("&") ? s.replace(/&(#x?[\da-f]+|\w+);/gi, (t, e) => (e[0] === "#" ? String.fromCodePoint(Math.min(0x10ffff, parseInt(e[1] === "x" || e[1] === "X" ? e.slice(2) : e.slice(1), /x/i.test(e[1]) ? 16 : 10) || 32)) : ENT[e] ?? t)) : s);
const corto = (n) => (n.startsWith("r:") ? n : n.slice(n.indexOf(":") + 1));
/** Nodo: { n: nome senza prefisso, a: attributi, c: figli, t: testo }. L'attributo "r:id" tiene il prefisso, per non confonderlo con "id". */
export function xml(s) {
  const radice = { n: "", a: {}, c: [], t: "" }, pila = [radice], re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<[?!][^>]*>|<\/[^>]+>|<([^\s/>]+)((?:\s+[^\s=>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g; let m;
  while ((m = re.exec(s))) {
    const su = pila[pila.length - 1];
    if (m[5] !== undefined) su.t += pulito(m[5]); else if (m[1] !== undefined) su.t += m[1];
    else if (m[2]) { const o = { n: corto(m[2]), a: {}, c: [], t: "" }; for (const z of m[3].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) o.a[corto(z[1])] = pulito(z[2] ?? z[3]); su.c.push(o); if (!m[4]) pila.push(o); }
    else if (m[0][1] === "/" && pila.length > 1) pila.pop();
  }
  return radice.c[0] || radice;
}
/** Primo figlio lungo un percorso: f(nodo, "pPr", "ind"). */
export const f = (o, ...nomi) => { for (const n of nomi) { if (!o) return; o = o.c.find((x) => x.n === n); } return o; };
export const tutti = (o, n) => (o ? o.c.filter((x) => x.n === n) : []);
export function cerca(o, n, out = []) { for (const x of o?.c || []) { if (x.n === n) out.push(x); cerca(x, n, out); } return out; }
export const val = (o, ...p) => f(o, ...p)?.a.val;
const LIMITE = 250e6; // un file piccolo può gonfiarsi: oltre questo si ferma prima di finire la memoria
/** Apre il pacchetto e controlla che sia del tipo atteso ("word" o "xl"). */
export function pacchetto(by, tipo) {
  const nome = tipo === "word" ? "Word" : "Excel", est = tipo === "word" ? ".docx" : ".xlsx";
  if (by[0] === 0xd0 && by[1] === 0xcf) throw new Error(`Questo file è nel formato vecchio di ${nome} oppure è protetto da password: aprilo e salvalo come ${est} senza password`);
  let z, tot = 0; try { z = unzipSync(by, { filter: (x) => { tot += x.originalSize; if (tot > LIMITE) throw new Error("troppo"); return true; } }); } catch { throw new Error(tot > LIMITE ? "Il file è troppo grande per il telefono" : `Questo non è un file ${est} leggibile`); }
  const P = {
    file: z, leggi: (p) => z[p.replace(/^\//, "")], xml: (p) => { const b = P.leggi(p); return b ? xml(strFromU8(b)) : undefined; },
    /** Relazioni di una parte: { id: { tipo, a (percorso), fuori } } */
    rel(p) { const i = p.lastIndexOf("/"), cart = p.slice(0, i), r = {}; for (const x of P.xml(`${cart}/_rels/${p.slice(i + 1)}.rels`)?.c || []) r[x.a.Id] = { tipo: x.a.Type.split("/").pop(), fuori: x.a.TargetMode === "External", a: x.a.TargetMode === "External" ? x.a.Target : strada(cart, x.a.Target) }; return r; },
  };
  const r = P.xml("_rels/.rels"), doc = r?.c.find((x) => /\/officeDocument$/.test(x.a.Type)); P.principale = doc ? strada("", doc.a.Target) : tipo === "word" ? "word/document.xml" : "xl/workbook.xml";
  if (!P.leggi(P.principale) || !(P.xml(P.principale).n === (tipo === "word" ? "document" : "workbook"))) throw new Error(`Questo non è un file ${est} leggibile`);
  return P;
}
const strada = (cart, t) => { if (t.startsWith("/")) return t.slice(1); const l = cart ? cart.split("/") : []; for (const x of t.split("/")) x === ".." ? l.pop() : x !== "." && l.push(x); return l.join("/"); };
/* ---- colori ---- */
const TEMA = ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];
export function tema(P, base) {
  const p = Object.values(P.rel(base)).find((x) => x.tipo === "theme")?.a, t = p && P.xml(p), e = f(t, "themeElements") || t, c = {}; for (const x of f(e, "clrScheme")?.c || []) { const k = x.c[0]; c[x.n] = (k?.a.lastClr || k?.a.val || "000000").toUpperCase(); }
  const fo = (n) => f(e, "fontScheme", n, "latin")?.a.typeface; return { c, indice: (i) => c[TEMA[i]] || "000000", maggiore: fo("majorFont"), minore: fo("minorFont") };
}
const NOMI = { text1: "dk1", dark1: "dk1", background1: "lt1", light1: "lt1", text2: "dk2", dark2: "dk2", background2: "lt2", light2: "lt2", hyperlink: "hlink", followedHyperlink: "folHlink" };
export const delTema = (t, n) => t.c[NOMI[n] || n];
/** Schiarisce (tinta > 0) o scurisce (< 0), come fa Excel. */
export const tinta = (h, k) => { if (!k) return h; return [0, 2, 4].map((i) => { const v = parseInt(h.slice(i, i + 2), 16); return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k).toString(16).padStart(2, "0"); }).join("").toUpperCase(); };
