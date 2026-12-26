// Word in PDF: legge il .docx (stili, elenchi, tabelle, immagini, sezioni) e lo impagina con lib/impagina.js.
import { pacchetto, tema, delTema, f, tutti, cerca, val } from "./ooxml.js";
import { penna, famiglia } from "./penna.js"; import { impagina, stendi, alto } from "./impagina.js";
const tw = (v, d = 0) => (v === undefined || v === "" || isNaN(parseFloat(v)) ? d : /pt$/.test(v) ? parseFloat(v) : /cm$/.test(v) ? parseFloat(v) * 28.35 : /in$/.test(v) ? parseFloat(v) * 72 : parseFloat(v) / 20), emu = (v) => (+v || 0) / 12700;
const si = (o) => !!o && !["0", "false", "off", "none"].includes(o.a.val), hex = (v) => (/^[\da-f]{6}$/i.test(v || "") ? v.toUpperCase() : null);
const EVID = { yellow: "FFFF00", green: "00FF00", cyan: "00FFFF", magenta: "FF00FF", blue: "0000FF", red: "FF0000", darkBlue: "000080", darkCyan: "008080", darkGreen: "008000", darkMagenta: "800080", darkRed: "800000", darkYellow: "808000", darkGray: "808080", lightGray: "C0C0C0", black: "000000" };
const lettere = (n) => { let s = ""; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + ((n - 1) % 26)) + s; return s; };
const romano = (n) => { let s = ""; for (const [v, r] of [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]]) while (n >= v) { s += r; n -= v; } return s; };
const conta = (n, tipo) => ({ lowerLetter: lettere(n), upperLetter: lettere(n).toUpperCase(), lowerRoman: romano(n), upperRoman: romano(n).toUpperCase(), decimalZero: String(n).padStart(2, "0"), none: "", ordinal: n + "°" })[tipo] ?? String(n);
export function wordInPdf(mupdf, by, caratteri) {
  const P = pacchetto(by, "word"), k = penna(mupdf, caratteri), base = P.principale, cart = base.slice(0, base.lastIndexOf("/") + 1), T = tema(P, base), avvisi = new Set();
  const relDoc = P.rel(base), perTipo = (t) => Object.values(relDoc).find((x) => x.tipo === t)?.a, sett = P.xml(perTipo("settings") || cart + "settings.xml");
  /* ---- proprietà: ogni livello copre il precedente ---- */
  const tipo = (o) => { const n = o?.a, t = n && (n.asciiTheme || n.hAnsiTheme); return t ? (/major/.test(t) ? T.maggiore : T.minore) || n.ascii || n.hAnsi : n?.ascii || n?.hAnsi; };
  const colore = (o) => (o?.a.themeColor && delTema(T, o.a.themeColor) && !o.a.themeTint && !o.a.themeShade ? delTema(T, o.a.themeColor) : hex(o?.a.val));
  function rPr(o, s = {}) {
    if (!o) return s; const r = { ...s };
    for (const x of o.c) switch (x.n) {
      case "rFonts": { const t = tipo(x); if (t) r.tipo = t; break; } case "sz": r.c = +x.a.val / 2 || r.c; break;
      case "b": r.b = si(x); break; case "i": r.i = si(x); break; case "u": r.u = si(x) && x.a.val !== undefined; break; case "strike": case "dstrike": r.ba = si(x); break; case "vanish": r.no = si(x); break;
      case "caps": r.caps = si(x); break; case "smallCaps": r.maiu = si(x); break; case "color": r.col = colore(x) || (x.a.val === "auto" ? null : r.col); break; case "spacing": r.sp = tw(x.a.val); break;
      case "highlight": r.ev = EVID[x.a.val] || null; break; case "shd": r.ev = hex(x.a.fill) || r.ev; break; case "vertAlign": r.va = x.a.val; break; case "position": r.alza = +x.a.val / 2; break;
    }
    return r;
  }
  const bordo = (b) => (!b || ["nil", "none"].includes(b.a.val) ? null : { w: Math.max(0.25, Math.min(6, (+b.a.sz || 4) / 8)), col: hex(b.a.color) || "000000", spazio: +b.a.space || 0, tipo: /dash/i.test(b.a.val) ? "dashed" : /dot/i.test(b.a.val) ? "dotted" : "" });
  function pPr(o, s = {}) {
    if (!o) return s; const r = { ...s };
    for (const x of o.c) switch (x.n) {
      case "pStyle": r.stile = x.a.val; break; case "jc": r.al = { end: "right", start: "left", distribute: "both" }[x.a.val] || x.a.val; break;
      case "ind": { const a = x.a, i = { ...r.ind }; const v = a.left ?? a.start, d = a.right ?? a.end; if (v !== undefined) i.sx = tw(v); if (d !== undefined) i.dx = tw(d); if (a.hanging !== undefined) i.prima = -tw(a.hanging); else if (a.firstLine !== undefined) i.prima = tw(a.firstLine); r.ind = i; break; }
      case "spacing": { const a = x.a; if (a.before !== undefined) r.prima = tw(a.before); if (a.after !== undefined) r.dopo = tw(a.after); if (/^(1|true|on)$/.test(a.beforeAutospacing)) r.prima = 14; if (/^(1|true|on)$/.test(a.afterAutospacing)) r.dopo = 14; if (a.line !== undefined) r.inter = !a.lineRule || a.lineRule === "auto" ? { tipo: "auto", v: +a.line / 240 } : { tipo: a.lineRule, v: tw(a.line) }; break; }
      case "contextualSpacing": r.vicini = si(x); break; case "keepNext": r.colProssimo = si(x); break; case "keepLines": r.intero = si(x); break; case "pageBreakBefore": r.nuovaPagina = si(x); break;
      case "tabs": r.tab = [...(r.tab || []).filter((t) => !x.c.some((y) => Math.abs(tw(y.a.pos) - t.x) < 0.5)), ...x.c.filter((y) => y.a.val !== "clear").map((y) => ({ x: tw(y.a.pos), al: { end: "right", start: "left", num: "left" }[y.a.val] || y.a.val, punti: { dot: ".", hyphen: "-", underscore: "_", middleDot: "·" }[y.a.leader] }))]; break;
      case "numPr": { const id = val(x, "numId"), l = val(x, "ilvl"); r.num = { id: id ?? r.num?.id, l: l !== undefined ? +l : r.num?.l || 0 }; break; }
      case "shd": r.sfondo = hex(x.a.fill); break; case "pBdr": r.bordi = { su: bordo(f(x, "top")), giu: bordo(f(x, "bottom")), sx: bordo(f(x, "left")), dx: bordo(f(x, "right")) }; break;
    }
    return r;
  }
  /* ---- stili ed elenchi ---- */
  const sx = P.xml(perTipo("styles") || cart + "styles.xml"), stili = {}, predef = {}; for (const s of tutti(sx, "style")) { stili[s.a.styleId] = s; if (/^(1|true)$/.test(s.a.default)) predef[s.a.type] = s.a.styleId; }
  const catena = (id) => { const l = []; for (let s = stili[id], n = 0; s && n < 20; s = stili[val(s, "basedOn")], n++) l.unshift(s); return l; };
  const doc0 = { r: rPr(f(sx, "docDefaults", "rPrDefault", "rPr"), { tipo: sx ? "Times New Roman" : "Calibri", c: sx ? 10 : 11 }), p: pPr(f(sx, "docDefaults", "pPrDefault", "pPr")) };
  const nx = P.xml(perTipo("numbering") || cart + "numbering.xml"), astr = {}, nums = {}, conti = {};
  for (const a of tutti(nx, "abstractNum")) astr[a.a.abstractNumId] = Object.fromEntries(tutti(a, "lvl").map((l) => [l.a.ilvl, l]));
  for (const a of tutti(nx, "abstractNum")) { const s = val(a, "numStyleLink"), n = s && f(stili[s], "pPr", "numPr", "numId")?.a.val, q = n && tutti(nx, "num").find((z) => z.a.numId === n); if (q) astr[a.a.abstractNumId] = astr[val(q, "abstractNumId")] || {}; }
  for (const n of tutti(nx, "num")) { const o = tutti(n, "lvlOverride"); nums[n.a.numId] = { a: val(n, "abstractNumId"), l: { ...(astr[val(n, "abstractNumId")] || {}), ...Object.fromEntries(o.filter((x) => f(x, "lvl")).map((x) => [x.a.ilvl, f(x, "lvl")])) }, da: Object.fromEntries(o.filter((x) => f(x, "startOverride")).map((x) => [x.a.ilvl, +val(x, "startOverride")])) }; }
  const inizio = (N, i) => N.da[i] ?? +(val(N.l[i], "start") ?? 1);
  function elenco(num) {
    const N = nums[num?.id], L = N?.l[num.l]; if (!L) return null; const c = (conti[N.a] ||= []);
    if (Object.keys(N.da).length && !N.usato) for (const i in N.da) c[i] = undefined; N.usato = 1;
    for (let i = 0; i < num.l; i++) c[i] ??= inizio(N, i); c[num.l] = c[num.l] === undefined ? inizio(N, num.l) : c[num.l] + 1; c.length = num.l + 1;
    const leg = !!f(L, "isLgl"), s = val(L, "numFmt") === "bullet" ? val(L, "lvlText") ?? "•" : (val(L, "lvlText") ?? "").replace(/%(\d)/g, (_, i) => conta(c[i - 1] ?? 1, leg ? "decimal" : val(N.l[i - 1], "numFmt")));
    return { L, s, punto: val(L, "numFmt") === "bullet" };
  }
  const chiaviSt = new Map();
  /** Stile pronto per la penna. Oggetti uguali per proprietà uguali: così i tratti si uniscono. */
  function st(r) {
    const c0 = r.c || 10, pic = r.va === "superscript" || r.va === "subscript", o = { fam: famiglia(r.tipo), b: !!r.b, i: !!r.i, c: pic ? c0 * 0.65 : c0, col: r.col || "000000", u: !!r.u, ba: !!r.ba, ev: r.ev || null, sp: r.sp || 0, su: (r.va === "superscript" ? c0 * 0.35 : r.va === "subscript" ? -c0 * 0.14 : 0) + (r.alza || 0) }, ch = JSON.stringify(o);
    if (!chiaviSt.has(ch)) chiaviSt.set(ch, o); return chiaviSt.get(ch);
  }
  /* ---- contenuto ---- */
  const note = [], notex = {}; for (const [t, n] of [["footnotes", "footnote"], ["endnotes", "endnote"]]) { const p = perTipo(t), x = p && P.xml(p); notex[n] = { p, l: Object.fromEntries(tutti(x, n).map((z) => [z.a.id, z])) }; }
  let area = { largo: 450, alto: 700 };
  const immagine = (rel, id) => { const r = rel[id]; if (!r || r.fuori) return null; const by = P.leggi(r.a); const im = by && k.immagine(r.a, by); if (!im) avvisi.add("Alcune immagini hanno un formato che non si può convertire"); return im; };
  function disegno(o, rel, agg, sez) {
    const x = f(o, "inline") || f(o, "anchor"); if (!x) return; const e = f(x, "extent"), w = emu(e?.a.cx), h = emu(e?.a.cy), blip = cerca(x, "blip")[0], anc = x.n === "anchor";
    for (const t of cerca(x, "txbxContent")) agg.dopo.push(...blocchi(t, rel, sez));
    if (cerca(x, "chart").length) avvisi.add("I grafici non vengono convertiti"); if (!blip) return;
    const im = immagine(rel, blip.a["r:embed"]); if (!im || !w || !h) return; const giro = (+(cerca(x, "xfrm")[0]?.a.rot || 0) / 60000) % 360, q = Math.min(1, area.largo / w, (area.alto * 0.98) / h);
    if (!anc) return { t: "img", im, w: w * q, h: h * q, giro };
    const H = f(x, "positionH"), V = f(x, "positionV"), rh = H?.a.relativeFrom, rv = V?.a.relativeFrom, al = f(H, "align")?.t, off = emu(f(H, "posOffset")?.t), voff = emu(f(V, "posOffset")?.t), sciolto = f(x, "wrapNone");
    if (sciolto) { agg.sopra.push((g, X, y) => { const s = g.s, m = g.marg || { sx: X, su: y, dx: 0, giu: 0 }, a0 = rh === "page" ? 0 : m.sx, a1 = rh === "page" ? g.w : g.w - m.dx, px = al ? (al === "center" ? (a0 + a1 - w) / 2 : al === "right" ? a1 - w : a0) : (rh === "page" ? 0 : rh === "column" ? X : m.sx) + off, py = (rv === "page" ? 0 : rv === "margin" ? m.su : y) + voff; if (/^(1|true)$/.test(x.a.behindDoc)) { const p = []; g.s = p; k.figura(g, im, px, py, w, h, giro); s.unshift(...p); g.s = s; } else k.figura(g, im, px, py, w, h, giro); }); return; }
    agg.prima.push({ pezzi: [{ t: "img", im, w: w * q, h: h * q, giro }], st: st(doc0.r), al: al === "center" || al === "right" ? al : off > area.largo * 0.3 && off + w > area.largo * 0.9 ? "right" : "left", ind: { sx: al ? 0 : Math.max(0, Math.min(off, area.largo - w * q)) }, prima: 4, dopo: 4 });
  }
  /** I tratti di un paragrafo, in ordine, con campi, collegamenti e revisioni accettate. */
  function tratti(p, r0, rel, agg, sez) {
    const out = [], campo = []; let S;
    const visita = (o, link) => { for (const x of o.c) switch (x.n) {
      case "r": tratto(x, link); break; case "hyperlink": { const u = rel[x.a["r:id"]]; visita(x, u?.fuori && /^(https?|mailto):/i.test(u.a) ? u.a : link); break; }
      case "ins": case "smartTag": case "moveTo": case "dir": case "bdo": visita(x, link); break; case "sdt": visita(f(x, "sdtContent") || { c: [] }, link); break;
      case "fldSimple": { const n = /^\s*(PAGE|NUMPAGES|SECTIONPAGES)\b/.exec(x.a.instr || "")?.[1]; if (n) { const s = st(rPr(f(x, "r", "rPr"), r0)); out.push({ t: "campo", nome: n === "PAGE" ? "PAGE" : "NUMPAGES", s: "1", st: s, w: k.largo("00", s) }); } else visita(x, link); break; }
      case "oMath": case "oMathPara": { const s = cerca(x, "t").map((t) => t.t).join(""); if (s) { out.push({ t: "testo", s, st: st({ ...r0, i: true, tipo: "Cambria" }) }); avvisi.add("Le formule matematiche diventano testo semplice"); } break; }
      case "AlternateContent": visita({ c: (f(x, "Choice") || f(x, "Fallback"))?.c || [] }, link); break;
    } };
    function tratto(x, link) {
      let rp = f(x, "rPr"), r = r0; const cs = val(rp, "rStyle"); if (cs) for (const s of catena(cs)) r = rPr(f(s, "rPr"), r); r = rPr(rp, r); if (r.no) return; S = st(r);
      const testo = (s) => { if (campo.length && campo.at(-1).fase === 1) return; if (campo.some((c) => c.nome)) return; if (r.caps) s = s.toUpperCase(); if (r.maiu && !r.caps) { for (const z of s.match(/[\p{Ll}]+|[^\p{Ll}]+/gu) || []) out.push({ t: "testo", s: z.toUpperCase(), st: /\p{Ll}/u.test(z) ? st({ ...r, c: (r.c || 10) * 0.8 }) : S, link }); return; } out.push({ t: "testo", s, st: S, link }); };
      for (const z of x.c) switch (z.n) {
        case "t": testo(z.t.replace(/[\r\n\t]+/g, " ")); break; case "tab": out.push({ t: "tab", st: S }); break; case "noBreakHyphen": testo("\u2011"); break; case "cr": out.push({ t: "br", st: S }); break;
        case "ptab": out.push({ t: "tab", st: S }); break; case "br": out.push(z.a.type === "page" || z.a.type === "column" ? { t: "salto", tipo: z.a.type, st: S } : { t: "br", st: S }); break;
        case "sym": testo(String.fromCodePoint(parseInt(z.a.char, 16) || 63)); break;
        case "instrText": if (campo.length) campo.at(-1).cod += z.t; break;
        case "fldChar": if (z.a.fldCharType === "begin") campo.push({ fase: 1, cod: "" }); else if (!campo.length) break; else { const c = campo.at(-1); if (c.fase === 1) { const n = /^\s*(PAGE|NUMPAGES|SECTIONPAGES)\b/i.exec(c.cod)?.[1]?.toUpperCase(); if (n) { c.nome = n; out.push({ t: "campo", nome: n === "PAGE" ? "PAGE" : "NUMPAGES", s: "1", st: S, w: k.largo("0", S) }); } c.fase = 2; } if (z.a.fldCharType === "end") campo.pop(); } break;
        case "drawing": { const i = disegno(z, rel, agg, sez); if (i) out.push(i); break; } case "AlternateContent": for (const y of (f(z, "Choice") || f(z, "Fallback"))?.c || []) if (y.n === "drawing") { const i = disegno(y, rel, agg, sez); if (i) out.push(i); } else if (y.n === "pict") vecchio(y); break;
        case "pict": case "object": vecchio(z); break;
        case "footnoteReference": case "endnoteReference": { const N = notex[z.n.slice(0, -9)], n = N?.l[z.a.id]; if (n) { note.push({ n, rel: P.rel(N.p) }); testo(String(note.length)); if (r.va !== "superscript") out.at(-1).st = st({ ...r, va: "superscript" }); } break; }
      }
      function vecchio(z) { for (const t of cerca(z, "txbxContent")) agg.dopo.push(...blocchi(t, rel, sez)); const d = cerca(z, "imagedata")[0], sh = cerca(z, "shape")[0]?.a.style || ""; const im = d && immagine(rel, d.a["r:id"]), m = (n) => { const v = new RegExp(`(?:^|;)\\s*${n}:([\\d.]+)(pt|in|cm|px)?`).exec(sh); return v ? +v[1] * ({ in: 72, cm: 28.35, px: 0.75 }[v[2]] || 1) : 0; }; if (im) { const w = m("width") || im.w * 0.75, h = m("height") || im.h * 0.75, q = Math.min(1, area.largo / w); out.push({ t: "img", im, w: w * q, h: h * q }); } }
    }
    visita(p); return out;
  }
  function parag(o, rel, tab = {}, sez) {
    const pp = f(o, "pPr"), id = val(pp, "pStyle") || predef.paragraph, cat = catena(id); let p = { ...pPr(tab.p, doc0.p) }, r = rPr(tab.r, doc0.r);
    let pst = {}; for (const s of cat) { pst = pPr(f(s, "pPr"), pst); r = rPr(f(s, "rPr"), r); } const dir = pPr(pp, {}), num = dir.num ? { id: dir.num.id ?? pst.num?.id, l: f(pp, "numPr", "ilvl") ? dir.num.l : pst.num?.l || 0 } : pst.num;
    if (num && !dir.num) { const N = nums[num.id]; const l = N && Object.entries(N.l).find(([, z]) => val(z, "pStyle") === id); if (l) num.l = +l[0]; }
    const e = num && num.id !== "0" ? elenco(num) : null; for (const [z, v] of Object.entries(pst)) p[z] = z === "ind" ? { ...p.ind, ...v } : v; if (e) { const l = pPr(f(e.L, "pPr")); if (l.ind) p.ind = { ...p.ind, ...l.ind, ...(f(cat.at(-1), "pPr", "ind") && pst.ind) }; if (l.tab) p.tab = [...(p.tab || []), ...l.tab]; }
    for (const [z, v] of Object.entries(dir)) p[z] = z === "ind" ? { ...p.ind, ...v } : v; p.stile = id;
    if (p.num?.id === "0" && pst.num && !dir.ind) p.ind = { ...p.ind, ...f(cat.at(-1), "pPr", "ind") && pst.ind };
    const agg = { prima: [], dopo: [], sopra: [] }, pezzi = tratti(o, r, rel, agg, sez), fine = st(rPr(f(pp, "rPr"), r)); if (f(pp, "rPr", "vanish") && !pezzi.length) return [];
    const q = { ...p, spostaFine: si(f(sett, "compat", "splitPgBreakAndParaMark")), pezzi, st: pezzi.length ? st(r) : fine, sopra: agg.sopra }; if (e) { let lr = rPr(f(pp, "rPr"), r); lr = rPr(f(e.L, "rPr"), { ...lr, u: false, ev: null }); if (e.punto && /symbol|wingdings/i.test(lr.tipo || "")) lr.tipo = "Arial"; q.lista = { s: e.s, st: st(lr), dopo: val(e.L, "suff"), al: val(e.L, "lvlJc") }; }
    return [...agg.prima, ...(agg.prima.length && !pezzi.length && !e ? [] : [q]), ...agg.dopo];
  }
  function tabel(o, rel, sez) {
    const tp = f(o, "tblPr"), cat = catena(val(tp, "tblStyle") || predef.table), look = f(tp, "tblLook")?.a || {}, bit = parseInt(look.val || "04A0", 16), usa = { firstRow: look.firstRow ? look.firstRow === "1" : bit & 32, lastRow: look.lastRow ? look.lastRow === "1" : bit & 64, firstCol: look.firstColumn ? look.firstColumn === "1" : bit & 128, lastCol: look.lastColumn ? look.lastColumn === "1" : bit & 256, righe: look.noHBand ? look.noHBand === "0" : !(bit & 512), col: look.noVBand ? look.noVBand === "0" : !(bit & 1024) };
    const cond = {}; for (const s of cat) for (const c of tutti(s, "tblStylePr")) (cond[c.a.type] ||= []).push(c); const prop = [...cat.map((s) => f(s, "tblPr")), tp].filter(Boolean);
    const bt = {}; for (const q of prop) for (const b of f(q, "tblBorders")?.c || []) bt[{ start: "left", end: "right" }[b.n] || b.n] = bordo(b); const mt = { su: 0, giu: 0, sx: 5.4, dx: 5.4 }, marg = (m, a) => { for (const x of m?.c || []) { const n = { top: "su", bottom: "giu", left: "sx", start: "sx", right: "dx", end: "dx" }[x.n]; if (n) a[n] = tw(x.a.w); } return a; }; for (const q of prop) marg(f(q, "tblCellMar"), mt);
    const tr = []; const cercaR = (x) => x.c.forEach((z) => (z.n === "tr" ? tr.push(z) : z.n === "sdt" ? cercaR(f(z, "sdtContent") || { c: [] }) : z.n === "ins" && cercaR(z))); cercaR(o);
    const celleDi = (r) => r.c.flatMap((z) => (z.n === "tc" ? [z] : z.n === "sdt" ? tutti(f(z, "sdtContent"), "tc") : [])); let griglia = tutti(f(o, "tblGrid"), "gridCol").map((c) => tw(c.a.w)), nc = griglia.length;
    const righe = tr.map((r) => { let da = +(val(r, "trPr", "gridBefore") || 0); return { r, c: celleDi(r).map((c) => { const n = +(val(c, "tcPr", "gridSpan") || 1), z = { c, da, n }; da += n; nc = Math.max(nc, da); return z; }) }; }); if (!righe.length || !nc) return [];
    while (griglia.length < nc) griglia.push(0); // valgono le larghezze scritte nelle celle, quando ci sono
    const lc = Array(nc).fill(0); for (const r of righe) for (const c of r.c) { const w = f(c.c, "tcPr", "tcW"); if (c.n === 1 && w && (w.a.type || "dxa") === "dxa") lc[c.da] = Math.max(lc[c.da], tw(w.a.w)); } const col0 = griglia.map((g, i) => lc[i] || g), sicure = col0.every((w) => w > 0);
    const tw0 = f(tp, "tblW")?.a, jc = val(tp, "jc"), ind = tw(f(tp, "tblInd")?.a.w), n = righe.length;
    const out = righe.map((R, i) => {
      const h = f(R.r, "trPr", "trHeight"), testa = si(f(R.r, "trPr", "tblHeader")), eccez = {}; for (const b of f(R.r, "tblPrEx", "tblBorders")?.c || []) eccez[b.n] = bordo(b); const BT = { ...bt, ...eccez };
      return { alta: h ? tw(h.a.val) : 0, esatta: h?.a.hRule === "exact", testa, intera: si(f(R.r, "trPr", "cantSplit")), celle: R.c.map(({ c, da, n: nn }) => {
        const cp = f(c, "tcPr"), vm = f(cp, "vMerge"), sotto = vm && vm.a.val !== "restart"; const tipi = []; const r1 = usa.firstRow ? i - 1 : i, c1 = usa.firstCol ? da - 1 : da;
        if (usa.col && c1 >= 0) tipi.push(c1 % 2 ? "band2Vert" : "band1Vert"); if (usa.righe && r1 >= 0) tipi.push(r1 % 2 ? "band2Horz" : "band1Horz"); if (usa.lastCol && da + nn === nc) tipi.push("lastCol"); if (usa.firstCol && !da) tipi.push("firstCol"); if (usa.lastRow && i === n - 1) tipi.push("lastRow"); if (usa.firstRow && !i) tipi.push("firstRow");
        const att = ["wholeTable", ...tipi].flatMap((t) => (cond[t] || []).map((x) => [t, x])); let sf = null, bb = {}, rr = null; const stR = { c: cat.flatMap((s) => f(s, "rPr")?.c || []) };
        for (const s of cat) sf = hex(f(s, "tcPr", "shd")?.a.fill) || sf; for (const [t, x] of att) { sf = hex(f(x, "tcPr", "shd")?.a.fill) || sf; for (const b of f(x, "tcPr", "tcBorders")?.c || []) { const d = { start: "left", end: "right" }[b.n] || b.n; if (/Horz|Row/.test(t) && d === "insideV") { bb.dentroV = bordo(b); continue; } if (d !== "insideH") bb[d] = bordo(b); } stR.c.push(...(f(x, "rPr")?.c || [])); }
        rr = stR.c.length ? stR : null; const sd = f(cp, "shd"); if (sd) sf = hex(sd.a.fill) || (sd.a.fill === "auto" ? null : sf); const db = {}; for (const b of f(cp, "tcBorders")?.c || []) db[{ start: "left", end: "right" }[b.n] || b.n] = bordo(b);
        const lato = (d, orlo, dentro) => (d in db ? db[d] : d in bb ? bb[d] : orlo ? BT[d] : BT[dentro]); let righeU = 1; if (vm && !sotto) for (let j = i + 1; j < n; j++) { const q = righe[j].c.find((z) => z.da === da), v = q && f(q.c, "tcPr", "vMerge"); if (!v || v.a.val === "restart") break; righeU++; } const cont = vm && (() => { const q = righe[i + 1]?.c.find((z) => z.da === da), v = q && f(q.c, "tcPr", "vMerge"); return v && v.a.val !== "restart"; })();
        return { da, n: nn, sotto, continua: cont, righe: righeU, sfondo: sf, va: val(cp, "vAlign"), margini: marg(f(cp, "tcMar"), { ...mt }), bordi: { su: lato("top", !i, "insideH"), giu: lato("bottom", i === n - 1, "insideH"), sx: lato("left", !da, "insideV"), dx: lato("right", da + nn >= nc, "insideV") }, blocchi: sotto ? [] : blocchi(c, rel, sez, { p: { c: cat.flatMap((s) => f(s, "pPr")?.c || []) }, r: rr }) };
      }) };
    });
    return [{ righe: out, adatta(largo) {
      let col = [...col0]; const tot = () => col.reduce((a, b) => a + b, 0), pc = tw0?.type === "pct" ? (/%/.test(tw0.w) ? parseFloat(tw0.w) / 100 : +tw0.w / 5000) : 0; if (!sicure) { const v = col.filter((w) => w > 0), m = v.length ? v.reduce((a, b) => a + b, 0) / v.length : largo / nc; col = col.map((w) => w || m); }
      const vuole = pc ? pc * largo : tw0?.type === "dxa" && +tw0.w > 0 && Math.abs(tw(tw0.w) - tot()) > tot() * 0.02 && !sicure ? tw(tw0.w) : tot(), lim = Math.min(vuole, largo + mt.sx + mt.dx), q = lim / tot(); col = col.map((w) => w * q); const w = tot();
      return { righe: out, col, x: jc === "center" ? (largo - w) / 2 : jc === "right" || jc === "end" ? largo - w : ind - mt.sx + (ind ? mt.sx : 0) };
    } }];
  }
  function blocchi(o, rel, sez, tab) {
    const out = []; for (const x of o?.c || []) if (x.n === "p") { out.push(...parag(x, rel, tab, sez)); const s = f(x, "pPr", "sectPr"); if (s && sez) sez(s, out); } else if (x.n === "tbl") out.push(...tabel(x, rel, sez)); else if (x.n === "sdt") out.push(...blocchi(f(x, "sdtContent"), rel, sez, tab)); else if (x.n === "ins" || x.n === "customXml") out.push(...blocchi(x, rel, sez, tab)); else if (x.n === "AlternateContent") out.push(...blocchi(f(x, "Choice") || f(x, "Fallback"), rel, sez, tab)); return out;
  }
  /* ---- sezioni ---- */
  const corpo = f(P.xml(base), "body"), sezioni = [], ultimaS = f(corpo, "sectPr"), pari = si(f(sett, "evenAndOddHeaders")); let prec = {};
  const misura = (s) => { const g = f(s, "pgSz")?.a || {}, m = f(s, "pgMar")?.a || {}, c = f(s, "cols"), w = tw(g.w, 595.3), h = tw(g.h, 841.9), M = { sx: Math.abs(tw(m.left, 56.7)) + tw(m.gutter), dx: Math.abs(tw(m.right, 56.7)), su: Math.abs(tw(m.top, 56.7)), giu: Math.abs(tw(m.bottom, 56.7)), testa: tw(m.header, 35.4), piede: tw(m.footer, 35.4) }, n = Math.max(1, Math.min(6, +(c?.a.num || 1))), sp = tw(c?.a.space, 35.4), L = w - M.sx - M.dx, cl = tutti(c, "col").map((x) => [tw(x.a.w), tw(x.a.space)]); const col = []; if (n > 1 && cl.length === n && c.a.equalWidth === "0") { let x = M.sx; for (const [a, b] of cl) { col.push([x, a]); x += a + b; } } else { const a = (L - sp * (n - 1)) / n; for (let i = 0; i < n; i++) col.push([M.sx + i * (a + sp), a]); } return { w, h, M, col, L }; };
  // le misure della sezione servono prima di leggerne il contenuto: si guarda avanti
  const props = []; for (const x of corpo.c) { const s = x.n === "p" && f(x, "pPr", "sectPr"); if (s) props.push(s); } props.push(ultimaS); let ns = 0; const pronta = () => { const m = misura(props[Math.min(ns, props.length - 1)]); area = { largo: m.col[0][1], alto: m.h - m.M.su - m.M.giu }; }; pronta();
  let acc = []; for (const x of corpo.c) { if (x.n === "sectPr") continue; const b = blocchi({ c: [x] }, relDoc); acc.push(...b); const s = x.n === "p" && f(x, "pPr", "sectPr"); if (s) { sezioni.push({ s, b: acc }); acc = []; ns++; pronta(); } } sezioni.push({ s: ultimaS, b: acc });
  if (note.length) { const s0 = st({ ...doc0.r, c: 9 }); const l = sezioni.at(-1).b; note.forEach(({ n, rel }, i) => { const b = blocchi(n, rel); if (b[0]?.pezzi) { b[0].pezzi.unshift({ t: "testo", s: `${i + 1} `, st: st({ ...doc0.r, c: 9, va: "superscript" }) }); if (!i) { b[0].bordi = { su: { w: 0.5, col: "888888", spazio: 4 } }; b[0].prima = 18; } } l.push(...b); }); avvisi.add("Le note a piè di pagina sono raccolte alla fine"); }
  const pagine = []; let c = null;
  sezioni.forEach((z, si2) => {
    const m = misura(z.s), refs = { ...prec }; for (const t of ["header", "footer"]) for (const r of tutti(z.s, t + "Reference")) refs[t + (r.a.type || "default")] = r.a["r:id"]; prec = refs; const titolo = si(f(z.s, "titlePg")), tipoS = val(z.s, "type"), nn = f(z.s, "pgNumType")?.a.start; const daCapo = nn !== undefined ? +nn : null;
    const testaDi = (g, quale) => { const id = titolo && g.primaSez ? refs[quale + "first"] : pari && g.num % 2 === 0 ? refs[quale + "even"] : refs[quale + "default"], r = relDoc[id]; return r ? { x: P.xml(r.a), rel: P.rel(r.a), a: r.a } : null; };
    let i = 0, g = null, prima = true; const pag = () => { g = k.pagina(m.w, m.h); g.num = prima && daCapo !== null ? daCapo : pagine.length ? pagine.at(-1).num + 1 : 1; g.primaSez = prima; prima = false; g.marg = m.M; g.testa = testaDi(g, "header"); g.piede = testaDi(g, "footer"); area = { largo: m.L, alto: 200 }; const pz = (o) => (o ? stendi(k, blocchi(o.x, o.rel), m.L) : []); g.lt = pz(g.testa); g.lp = pz(g.piede); g.m = m; g.su = Math.max(m.M.su, g.lt.length ? m.M.testa + alto(g.lt) : 0); g.giu = m.h - Math.max(m.M.giu, g.lp.length ? m.M.piede + alto(g.lp) : 0); if (g.giu - g.su < 60) { g.su = m.M.su; g.giu = m.h - m.M.giu; } pagine.push(g); };
    let suCol = null, limite = null; const nuova = (tipo) => { if (!g || tipo === "page" || ++i >= m.col.length) { if (tipo !== "page" && g === null) i = 0; pag(); i = 0; suCol = limite = null; } return { g, x: m.col[i][0], su: suCol ?? g.su, giu: limite ?? g.giu }; };
    const pezzi = stendi(k, z.b, m.col[0][1]); let da = null;
    if (c && tipoS === "continuous" && Math.abs(c.g.w - m.w) < 1) { g = c.g; prima = false; const y0 = c.yMax ?? c.y; if (g.giu - y0 > 30) { suCol = y0; da = { g, x: m.col[0][0], su: y0, giu: g.giu, y: y0 }; } else g = null; }
    // colonne seguite da una sezione continua: si pareggiano
    const seg = sezioni[si2 + 1]; if (m.col.length > 1 && (!seg || val(seg.s, "type") === "continuous")) { const top = suCol ?? m.M.su, spazio = m.h - m.M.giu - top, tot = alto(pezzi); if (tot < spazio * m.col.length * 0.95) { let H = tot / m.col.length; for (; H < spazio; H += 6) { let q = 0, h = 0; for (const p of pezzi) { const e = (h ? p.prima || 0 : 0) + p.h; if (h + e > H) { q++; h = p.h; } else h += e; h += p.dopo || 0; } if (q < m.col.length) break; } da ||= nuova(); limite = da.giu = Math.min(da.giu, top + H + 6); if (suCol === null) suCol = da.su; } }
    c = impagina(pezzi, { nuova }, da); if (m.col.length > 1) c.yMax = limite ?? c.g.giu; if (si2 < sezioni.length - 1) { const t = val(sezioni[si2 + 1].s, "type"); if ((t === "oddPage" || t === "evenPage") && (c.g.num + 1) % 2 === (t === "oddPage" ? 0 : 1)) { const v = k.pagina(m.w, m.h); v.num = c.g.num + 1; v.lt = v.lp = []; v.m = m; pagine.push(v); } }
  });
  for (const g of pagine) { const campi = { PAGE: g.num, NUMPAGES: pagine.length }; const giu = (l, y) => { for (const p of l) { y += p.prima || 0; p.disegna(g, g.m.M.sx, y, campi); y += p.h + (p.dopo || 0); } }; giu(g.lt, g.m.M.testa); giu(g.lp, g.h - g.m.M.piede - alto(g.lp)); }
  if (k.assenti) avvisi.add("Qualche carattere speciale non è disponibile ed è diventato un punto interrogativo");
  const pr = P.xml("docProps/core.xml"); return { ...k.fine({ titolo: f(pr, "title")?.t.trim(), autore: f(pr, "creator")?.t.trim() }), avvisi: [...avvisi] };
}
