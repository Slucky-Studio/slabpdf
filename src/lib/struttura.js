// Da una pagina PDF a parole, linee, tabelle e figure. Misure in punti, dall'angolo in alto a sinistra.
import { inRighe } from "./lettura.js"; import { valore } from "./numeri.js";
export const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const OCR = /SlabVuoto|GlyphLess|HiddenHorz|Invisible/i, esa = (c) => (c || [0]).length === 1 ? [c[0], c[0], c[0]] : c.length === 4 ? [0, 1, 2].map((i) => (1 - c[i]) * (1 - c[3])) : c, col = (c) => esa(c).map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
const scatola = (m, x0, y0, x1, y1) => { const p = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]), X = p.map((q) => q[0]), Y = p.map((q) => q[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
/** Parole: { t, x, y, w, h, base, c (corpo), f: { nome, b, i }, col, att (attaccata alla precedente) } */
export function leggiPagina(mupdf, p) {
  const B = p.getBounds(), W = B[2] - B[0], H = B[3] - B[1], parole = [], M = mupdf.Matrix.translate(-B[0], -B[1]); let q = null, storte = 0, riga = 0, vuote = 0;
  const st = p.toStructuredText("preserve-whitespace,preserve-ligatures"); let ok = true;
  st.walk({
    beginLine(_, wm, d) { q = null; riga++; ok = !wm && d[0] > 0.98; },
    onChar(ch, o, fo, c, z, co) {
      if (!ok) { if (ch.trim()) storte++; return; } if (!ch.trim() || ch === "\u00ad") { q = null; return; } if (ch === "\ufffd" || ch < " ") return; ch = { ﬁ: "fi", ﬂ: "fl", ﬀ: "ff", ﬃ: "ffi", ﬄ: "ffl", "\uf0b7": "•", "\uf0a7": "▪", "\uf0d8": "➢", "\uf0fc": "✔", "\uf02d": "–" }[ch] || ch; if (/[\u00a0\u2000-\u200b\u202f]/.test(ch)) { q = null; return; }
      const nome = fo.getName().replace(/^[A-Z]{6}\+/, ""), k = `${nome}|${c.toFixed(1)}|${co}`, x0 = Math.min(z[0], z[4]) - B[0], x1 = Math.max(z[2], z[6]) - B[0], base = o[1] - B[1]; if (OCR.test(nome)) vuote++;
      if (x1 < -5 || x0 > W + 5 || base < -5 || base > H + 5) return;
      if (q && Math.abs(base - q.base) < c * 0.6 && x0 - (q.x + q.w) < c * 0.22 && x0 > q.x - c * 0.3) { if (q.k === k && Math.abs(base - q.base) < 0.5) { q.t += ch; q.w = Math.max(q.w, x1 - q.x); q.xs.push([x0, x1]); return; } } else q = null;
      const n = { t: ch, xs: [[x0, x1]], x: x0, w: x1 - x0, base, c, y: base - c * 0.78, h: c, k, riga, f: { nome, b: fo.isBold() || /bold|black|heavy|semibold|demi/i.test(nome), i: fo.isItalic() || /italic|oblique/i.test(nome) }, col: col(co), att: !!q }; parole.push(n); q = n;
    },
  }); st.destroy();
  // disegni della pagina: linee, fondi colorati, immagini
  const o = [], v = [], fondi = [], img = [], forme = [], vis = (c, a) => a > 0.05 && esa(c).some((z) => z < 0.96);
  const seg = (x0, y0, x1, y1, s, c) => { if (Math.abs(y1 - y0) < 0.8 && Math.abs(x1 - x0) > 4) o.push({ y: (y0 + y1) / 2, a: Math.min(x0, x1), b: Math.max(x0, x1), s, c }); else if (Math.abs(x1 - x0) < 0.8 && Math.abs(y1 - y0) > 4) v.push({ x: (x0 + x1) / 2, a: Math.min(y0, y1), b: Math.max(y0, y1), s, c }); };
  const giro = (path, m, f) => { let p0, i0, curve = 0, n = 0, obl = 0; const b = [1e9, 1e9, -1e9, -1e9], T = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], va = (q2) => { b[0] = Math.min(b[0], q2[0]); b[1] = Math.min(b[1], q2[1]); b[2] = Math.max(b[2], q2[0]); b[3] = Math.max(b[3], q2[1]); }, l = (q2) => { n++; if (Math.abs(q2[0] - p0[0]) > 1 && Math.abs(q2[1] - p0[1]) > 1) obl++; f?.(p0, q2); va(q2); p0 = q2; }; path.walk({ moveTo(x, y) { p0 = i0 = T(x, y); va(p0); }, lineTo(x, y) { l(T(x, y)); }, curveTo(a, c, d, e, x, y) { curve++; p0 = T(x, y); va(p0); }, closePath() { if (p0 && i0) l(i0); } }); return { b, curve, obl, n }; };
  const fuori = (b) => b[2] <= 0 || b[3] <= 0 || b[0] >= W || b[1] >= H;
  const dev = new mupdf.Device({
    strokePath(path, s, m, cs, c, a) { if (!vis(c, a)) return; const sp = s.getLineWidth() * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), co = col(c), r = giro(path, m, (p0, p1) => seg(p0[0], p0[1], p1[0], p1[1], sp, co)); if ((r.curve || r.obl) && !fuori(r.b)) forme.push(r.b); },
    fillPath(path, eo, m, cs, c, a) {
      const co = col(c), pezzi = []; let r = giro(path, m, null); if (fuori(r.b)) return; const [x0, y0, x1, y1] = r.b; if (r.curve || r.obl) { if (vis(c, a)) forme.push(r.b); return; }
      // un solo tracciato può contenere molti rettangoli sottili: si guardano uno per uno
      if (r.n > 5) { let cur = null; const T = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], va = (x, y) => { const q2 = T(x, y); cur[0] = Math.min(cur[0], q2[0]); cur[1] = Math.min(cur[1], q2[1]); cur[2] = Math.max(cur[2], q2[0]); cur[3] = Math.max(cur[3], q2[1]); }; path.walk({ moveTo(x, y) { if (cur) pezzi.push(cur); cur = [1e9, 1e9, -1e9, -1e9]; va(x, y); }, lineTo: va }); if (cur) pezzi.push(cur); } else pezzi.push([x0, y0, x1, y1]);
      for (const [a0, b0, a1, b1] of pezzi) { const w = a1 - a0, h = b1 - b0; if (h <= 3 && w > 4 && w > h * 2) { if (vis(c, a)) o.push({ y: (b0 + b1) / 2, a: a0, b: a1, s: h, c: co }); } else if (w <= 3 && h > 4) { if (vis(c, a)) v.push({ x: (a0 + a1) / 2, a: b0, b: b1, s: w, c: co }); } else if (w > 3 && h > 3) fondi.push({ b: [a0, b0, a1, b1], c: a > 0.05 ? co : null }); }
    },
    fillImage(im, m, a) { const b = scatola(m, 0, 0, 1, 1); if (a > 0.05 && !fuori(b)) img.push({ b, m: [...m], w: im.getWidth(), h: im.getHeight() }); },
  });
  p.run(dev, M); dev.close();
  const area = img.reduce((s, z) => s + Math.max(0, Math.min(W, z.b[2]) - Math.max(0, z.b[0])) * Math.max(0, Math.min(H, z.b[3]) - Math.max(0, z.b[1])), 0) / (W * H), totale = parole.reduce((s, z) => s + z.t.length, 0);
  const scansione = vuote > totale * 0.5 || (area > 0.85 && !!totale && new Set(parole.map((z) => z.f.nome)).size === 1);
  if (scansione) { // l'altezza letta dall'immagine balla: si porta ai corpi più vicini e si dimentica lo stile inventato
    const m = mediana(parole.map((z) => z.c)); for (const r of inRighe(parole)) { const c = mediana(r.map((z) => z.c)), corpo = Math.abs(c / m - 1) < 0.22 ? m : c, fin = Math.max(5, Math.round(corpo * 2) / 2); for (const z of r) Object.assign(z, { c: fin, h: fin, y: z.base - fin * 0.78, col: "000000", f: { nome: "Arial", b: false, i: false }, k: "s" + fin, att: false }); } }
  // una linea verticale separa anche due scritte che si toccano
  if (!scansione && v.length) for (let i = 0; i < parole.length; i++) { const z = parole[i], n = [...z.t].length; if (n < 2 || z.xs.length !== n) continue; for (const l of v) { if (l.x < z.x + 1 || l.x > z.x + z.w - 1 || l.a > z.base - z.c * 0.6 || l.b < z.base - z.c * 0.1) continue; const k = z.xs.findIndex(([a, b]) => (a + b) / 2 > l.x); if (k < 1) continue; const t = [...z.t], fine = z.x + z.w; parole.splice(i + 1, 0, { ...z, t: t.slice(k).join(""), xs: z.xs.slice(k), x: z.xs[k][0], w: fine - z.xs[k][0], att: false }); Object.assign(z, { t: t.slice(0, k).join(""), w: z.xs[k - 1][1] - z.x, xs: z.xs.slice(0, k) }); break; } }
  return { W, H, parole, o, v, fondi, img, forme, storte, scansione, copre: area > 0.7 };
}
/** Linee di una tabella fotografata. `px`: grigi, `k`: punti per pixel. */
export function lineeDaPixel(px, w, h, stride, k) {
  const o = [], v = [], min = Math.round(w * 0.07), scuro = new Uint8Array(w * h), R = 24; // scuro rispetto a quello che ha attorno: regge le ombre
  const I = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += px[y * stride + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
  for (let y = 0; y < h; y++) { const a = Math.max(0, y - R), b = Math.min(h, y + R); for (let x = 0; x < w; x++) { const c = Math.max(0, x - R), d = Math.min(w, x + R), m = (I[b * (w + 1) + d] - I[a * (w + 1) + d] - I[b * (w + 1) + c] + I[a * (w + 1) + c]) / ((b - a) * (d - c)); if (px[y * stride + x] < m * 0.82 - 4) scuro[y * w + x] = 1; } }
  const corre = (n, m, at, fuori) => { for (let i = 1; i < n - 1; i++) { let da = -1, buco = 0, pieni = 0; for (let j = 0; j <= m; j++) { const s = j < m && (at(i, j) || at(i - 1, j) || at(i + 1, j)); if (s) { if (da < 0) da = j, pieni = 0; pieni++; buco = 0; } else if (da >= 0 && (++buco > 3 || j === m)) { const l = j - buco + 1 - da; if (l >= min && pieni > l * 0.85) fuori(i, da, j - buco + 1); da = -1; } } } };
  corre(h, w, (y, x) => scuro[y * w + x], (y, a, b) => o.push({ y: y * k, a: a * k, b: b * k, s: 0.75, c: "000000" })); corre(w, h, (x, y) => scuro[y * w + x], (x, a, b) => v.push({ x: x * k, a: a * k, b: b * k, s: 0.75, c: "000000" }));
  // via le zone piene (foto, fasce scure): una linea ha il vuoto vicino
  const isolata = (l, z) => { const n = 5; return l.filter((s) => { let sp = 0; for (const q of l) if (Math.abs(q[z] - s[z]) < n * k * 2 && q.a < s.b && q.b > s.a) sp = Math.max(sp, Math.abs(q[z] - s[z]) / k); return sp < 8; }); };
  return { o: isolata(o, "y"), v: isolata(v, "x") };
}
/** Unisce i segmenti allineati e a contatto. */
const unisci = (l, z, tol = 2, salto = 3) => { const out = []; for (const s of [...l].sort((a, b) => a[z] - b[z] || a.a - b.a)) { const q = out.find((r) => Math.abs(r[z] - s[z]) <= tol && s.a <= r.b + salto && s.b >= r.a - salto); if (q) { const n = q.b - q.a, m = s.b - s.a; q[z] = (q[z] * n + s[z] * m) / (n + m); q.a = Math.min(q.a, s.a); q.b = Math.max(q.b, s.b); } else out.push({ ...s }); } return out.length < l.length ? unisci(out, z, tol, salto) : out; };
const livelli = (l, tol) => { const out = []; for (const x of [...l].sort((a, b) => a - b)) if (out.length && x - out.at(-1).at(-1) <= tol) out.at(-1).push(x); else out.push([x]); return out.map((g) => g.reduce((a, b) => a + b, 0) / g.length); };
const testoDi = (ps) => righeDi(ps).map((r) => r.map((z, i) => (i && !z.att ? " " : "") + z.t).join("")).join(" ");
/** Parole in righe, da sinistra a destra. */
export const righeDi = (ps) => { const l = inRighe(ps); for (const r of l) r.sort((a, b) => a.x - b.x); return l; };
const orli = (c) => [Math.min(...c.parole.map((z) => z.x)), Math.max(...c.parole.map((z) => z.x + z.w))];
const allinea = (celle, x0, x1) => { const cc = celle.filter((c) => c.parole.length), l = cc.map(orli); if (l.length < 2) { const [a, b] = l[0] || [x0, x1], s = a - x0, d = x1 - b; return s > 12 && Math.abs(s - d) < 4 ? "center" : s > d * 3 + 8 ? "right" : "left"; } const vario = (f) => { const v = l.map(f), m = mediana(v); return mediana(v.map((z) => Math.abs(z - m))) + v.filter((z) => Math.abs(z - m) > 3).length / v.length * 4; }, s = vario((z) => z[0]), d = vario((z) => z[1]), c = vario((z) => (z[0] + z[1]) / 2); if (d < s - 0.4 && d <= c + 0.3) return "right"; if (c < s - 0.8 && c < d - 0.8) return "center"; if (Math.abs(d - s) <= 0.4 && cc.filter((z) => valore(testoDi(z.parole))?.fmt.includes("0.0")).length > l.length * 0.6) return "right"; return Math.abs(d - s) <= 0.4 && x1 - mediana(l.map((z) => z[1])) < (mediana(l.map((z) => z[0])) - x0) * 0.4 ? "right" : "left"; };
/* ---- tabelle con le linee ---- */
function conLinee(P, W) {
  const O = unisci(P.o, "y").filter((s) => s.b - s.a > 8), V = unisci(P.v, "x").filter((s) => s.b - s.a > 6), T = 3.5, nodi = [...O.map((s) => ({ s, o: 1 })), ...V.map((s) => ({ s }))], gruppo = nodi.map((_, i) => i), rad = (i) => (gruppo[i] === i ? i : (gruppo[i] = rad(gruppo[i])));
  for (let i = 0; i < O.length; i++) for (let j = 0; j < V.length; j++) { const a = O[i], b = V[j]; if (b.x >= a.a - T && b.x <= a.b + T && a.y >= b.a - T && a.y <= b.b + T) gruppo[rad(i)] = rad(O.length + j); }
  const G = new Map(); nodi.forEach((n, i) => { const r = rad(i); if (!G.has(r)) G.set(r, { o: [], v: [] }); G.get(r)[n.o ? "o" : "v"].push(n.s); }); const out = [];
  for (const g of G.values()) {
    if (!g.o.length || !g.v.length) continue; const xs = livelli(g.v.map((s) => s.x), T), ys = livelli(g.o.map((s) => s.y), T); // un lato aperto si chiude dove finiscono le linee
    const sx = Math.min(...g.o.map((s) => s.a)), dx = Math.max(...g.o.map((s) => s.b)), su = Math.min(...g.v.map((s) => s.a)), giu = Math.max(...g.v.map((s) => s.b)); if (sx < xs[0] - 8) xs.unshift(sx); if (dx > xs.at(-1) + 8) xs.push(dx); if (su < ys[0] - 6) ys.unshift(su); if (giu > ys.at(-1) + 6) ys.push(giu);
    const nc = xs.length - 1, nr = ys.length - 1; if (nc < 1 || nr < 1 || nc * nr < 2 || nc > 60) continue; const haV = (r, c) => { const m = (ys[r] + ys[r + 1]) / 2; return g.v.some((s) => Math.abs(s.x - xs[c]) <= T + 0.5 && s.a <= m && s.b >= m); }, haO = (r, c) => { const m = (xs[c] + xs[c + 1]) / 2; return g.o.some((s) => Math.abs(s.y - ys[r]) <= T + 0.5 && s.a <= m && s.b >= m); };
    const di = Array.from({ length: nr }, () => Array(nc).fill(null)), celle = [];
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) { if (di[r][c]) continue; let n = 1, m = 1; while (c + n < nc && !di[r][c + n] && !haV(r, c + n)) n++; while (r + m < nr && Array.from({ length: n }, (_, i) => !di[r + m][c + i] && !haO(r + m, c + i)).every(Boolean)) m++; const z = { r, c, n, m, parole: [] }; celle.push(z); for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) di[r + i][c + j] = z; }
    if (celle.length < 2) continue; const dentro = P.parole.filter((z) => { const x = z.x + z.w / 2, y = z.base - z.c * 0.3; return x > xs[0] && x < xs.at(-1) && y > ys[0] && y < ys.at(-1); }); if (!dentro.length) continue;
    for (const z of dentro) { const x = z.x + z.w / 2, y = z.base - z.c * 0.3, c = xs.findIndex((q, i) => x < xs[i + 1]), r = ys.findIndex((q, i) => y < ys[i + 1]); di[r][c].parole.push(z); }
    if (celle.filter((c) => c.parole.length).length < 2) continue; const s = mediana([...g.o, ...g.v].map((q) => q.s || 0.5)); out.push(rifinisci({ x: xs, y: ys, celle, bordi: { w: Math.max(0.25, Math.min(3, s)), c: g.o[0].c }, dentro }, W));
  }
  return out;
}
/** Fascia con molte righe di testo e nessuna linea in mezzo: si divide seguendo il testo. */
function rifinisci(t) {
  const ys = [t.y[0]], celle = []; let R = 0;
  for (let r = 0; r < t.y.length - 1; r++) {
    const qui = t.celle.filter((c) => c.r === r), sola = qui.every((c) => c.m === 1) && !t.celle.some((c) => c.r < r && c.r + c.m > r), righe = sola ? righeDi(qui.flatMap((c) => c.parole.map((z) => Object.assign(z, { cella: c })))) : [], piene = righe.filter((l) => new Set(l.map((z) => z.cella)).size > 1).length;
    if (righe.length >= 3 && piene >= righe.length * 0.6 && qui.length > 1) { const fasce = accorpa(righe, (l) => new Set(l.map((z) => z.cella.c))); fasce.forEach((f, i) => { for (const c of qui) celle.push({ ...c, r: R, m: 1, parole: f.flat().filter((z) => z.cella === c) }); const giu = i === fasce.length - 1 ? t.y[r + 1] : (Math.max(...f.at(-1).map((z) => z.base)) + Math.min(...fasce[i + 1][0].map((z) => z.y))) / 2; ys.push(giu); R++; }); t.senzaRighe = true; }
    else { for (const c of qui) celle.push({ ...c, r: R, vera: r }); ys.push(t.y[r + 1]); R++; }
    t.dove ||= []; t.dove[r] = R - 1;
  }
  for (const c of celle) if (c.vera !== undefined && c.m > 1) c.m = t.dove[c.vera + c.m - 1] - c.r + 1; return { ...t, y: ys, celle };
}
/** Le righe che continuano la voce di sopra (prima colonna vuota, attaccate) si uniscono a lei. */
function accorpa(righe, colonne) {
  const base = righe.map((r) => mediana(r.map((z) => z.base))), passo = mediana(base.slice(1).map((b, i) => b - base[i])), corpo = mediana(righe.flat().map((z) => z.c)), col = righe.map(colonne), prima = Math.min(...col.flatMap((c) => [...c])), tutte = new Set(col.flatMap((c) => [...c])).size, out = [];
  righe.forEach((r, i) => { const salto = i ? base[i] - base[i - 1] : 99, su = out.at(-1); if (su && !col[i].has(prima) && col[i].size <= Math.max(1, tutte / 3) && salto <= Math.max(corpo * 1.55, 0) && salto <= passo * 1.15 && !r.some((z) => valore(z.t) && r.length === 1) && [...col[i]].every((c) => su.flat().some((z) => colonne([z]).has(c)))) su.push(r); else out.push([r]); }); return out;
}
/* ---- tabelle senza linee: contano gli allineamenti ---- */
function pezzi(r) { const out = []; for (const z of r) { const u = out.at(-1); if (u && z.x - (u.x + u.w) < Math.max(z.c, u.c) * 1.05) { u.w = Math.max(u.w, z.x + z.w - u.x); u.p.push(z); } else out.push({ x: z.x, w: z.w, c: z.c, p: [z] }); } return out; }
function senzaLinee(parole, W, severa) {
  const righe = righeDi(parole).map((r) => ({ r, p: pezzi(r), y0: Math.min(...r.map((z) => z.y)), y1: Math.max(...r.map((z) => z.y + z.h)), b: mediana(r.map((z) => z.base)), c: mediana(r.map((z) => z.c)) })), out = []; let i = 0;
  // corridoi verticali vuoti: ogni riga può coprirli solo di rado (un titolo largo)
  const corridoi = (l, tol) => { const x0 = Math.min(...l.flatMap((q) => q.p.map((z) => z.x))), x1 = Math.max(...l.flatMap((q) => q.p.map((z) => z.x + z.w))), n = Math.ceil(x1 - x0) + 1, cop = new Uint16Array(n); for (const q of l) for (const z of q.p) for (let x = Math.max(0, Math.floor(z.x - x0)); x < Math.min(n, Math.ceil(z.x + z.w - x0)); x++) cop[x]++; const g = []; let da = -1; for (let x = 0; x < n; x++) { if (cop[x] <= tol) { if (da < 0) da = x; } else { if (da > 0 && x - da >= 3.5) g.push([x0 + da, x0 + x]); da = -1; } } return { g, x0, x1 }; };
  while (i < righe.length) {
    if (righe[i].p.length < 2) { i++; continue; } let l = [righe[i]], j = i + 1, max = corridoi(l, 0).g.length;
    for (; j < righe.length; j++) { const q = righe[j], u = l.at(-1), aria = q.b - u.b; if (aria > Math.max(q.c, u.c) * 3.6) break; const n = corridoi([...l, q], 0).g.length; if (q.p.length === 1) { const z = q.p[0], g = corridoi(l, 0).g; if (g.some(([a, b]) => z.x < a - 2 && z.x + z.w > b + 2) || aria > q.c * 1.7) break; const dopo = righe[j + 1]; if (aria <= q.c * 1.55 && z.x > l[0].p[0].x + 20) { l.push(q); continue; } if (!dopo || (dopo.p.length < 2 && !(z.x > g[0]?.[0]))) break; } else if (n < 1 || (l.length >= 3 && n < max * 0.6)) break; l.push(q); max = Math.max(Math.min(max, n), n); }
    while (l.length && l.at(-1).p.length < 2 && l.at(-1).p[0].x < l[0].p[1]?.x - 3) l.pop(); const fine = i + l.length, piene = l.filter((q) => q.p.length > 1), tol = l.length >= 6 ? Math.max(1, Math.floor(l.length * 0.08)) : 0, { g, x0, x1 } = corridoi(l, tol), nc = g.length + 1;
    const xs = [x0, ...g.map(([a, b]) => (a + b) / 2), x1 + 0.5], cella = (z) => { const m = z.x + z.w / 2; let c = xs.findIndex((_, k) => m < xs[k + 1]); return c < 0 ? nc - 1 : c; };
    let buona = nc >= 2 && (piene.length >= 3 || (piene.length >= 2 && nc >= 3)) && piene.length >= l.length * 0.5 && piene.filter((q) => q.p.length >= nc * 0.5).length >= Math.max(2, piene.length * 0.3) && (piene.length > 2 || Math.min(...piene.map((q) => q.p.length)) >= nc * 0.6);
    if (buona) { // due colonne di testo corrente non sono una tabella
      const perCol = Array.from({ length: nc }, (_, c) => l.flatMap((q) => q.p.filter((z) => cella(z) === c))), lunghe = perCol.filter((v) => mediana(v.map((z) => z.w)) > W * 0.26 && mediana(v.map((z) => z.p.length)) > 4).length; if (lunghe >= 2) buona = false;
      const numeri = perCol.filter((v) => v.length && v.filter((z) => valore(z.p.map((y) => y.t).join(" "))).length >= v.length * 0.5).length; if (severa && buona && nc === 2 && !(piene.length >= 4 && numeri)) buona = false; if (severa && buona && !numeri && piene.length < 4) buona = false;
      if (buona && nc === 2 && perCol[0].length && perCol[0].every((z) => z.p.length === 1 && ELENCO.test(z.p[0].t))) buona = false; // elenco puntato
    }
    if (!buona) { i = Math.max(i + 1, i + (l.length > 3 ? 1 : l.length)); continue; }
    // l'intestazione può avere scritte così vicine da sembrare una frase: conta se ogni parola cade in una colonna
    const su = righe[i - 1], attorno = su && !su.usata && nc >= 3 && l[0].b - su.b < l[0].c * 2.4 && su.r.filter((z) => cella({ x: z.x, w: 0 }) !== cella({ x: z.x + z.w, w: 0 })).length <= 1 && new Set(su.r.map(cella)).size >= nc * 0.6; if (attorno) l.unshift({ ...su, p: su.r.map((z) => ({ x: z.x, w: z.w, c: z.c, p: [z] })) });
    for (const q of l) q.usata = 1; for (let j = i; j < fine; j++) righe[j].usata = 1;
    for (const q of l) for (const z of q.p) for (const y of z.p) y.co = cella(z.p.length > 1 && xs.some((x) => x > z.x + 2 && x < z.x + z.w - 2) && z.w > (xs[cella(y) + 1] - xs[cella(y)]) * 0.5 ? y : z);
    const fasce = accorpa(l.map((q) => q.r), (r) => new Set(r.map((z) => z.co))), ys = [l[0].y0 - 1], celle = []; fasce.forEach((fa, r) => { const ps = fa.flat(); for (let c = 0; c < nc; c++) celle.push({ r, c, n: 1, m: 1, parole: ps.filter((z) => z.co === c) }); ys.push(r === fasce.length - 1 ? Math.max(...ps.map((z) => z.y + z.h)) + 1 : (Math.max(...ps.map((z) => z.y + z.h)) + Math.min(...fasce[r + 1].flat().map((z) => z.y))) / 2); });
    out.push({ x: xs, y: ys, celle, bordi: null, dentro: l.flatMap((q) => q.r) }); i = fine;
  }
  return out;
}
const ELENCO = /^([•●▪■◦○‣➢✔✓·\-–—]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)]|[ivx]{1,5}[.)]|\d{1,2}(\.\d{1,2})+\.?)$/;
/** I totali stanno spesso subito sotto le linee: entrano nella tabella, se cadono nelle sue colonne. */
function totali(q, parole, altre) {
  const nc = q.x.length - 1, corpo = mediana(q.dentro.map((z) => z.c)), sotto = righeDi(parole.filter((z) => z.base > q.y.at(-1) && z.base < q.y.at(-1) + corpo * 9 && !altre.some((t) => t.dentro.includes(z)))); let giu = q.y.at(-1);
  for (const r of sotto) { const b = mediana(r.map((z) => z.base)), col = (z) => q.x.findIndex((x, i) => i < nc && z.x >= x - 3 && z.x + z.w <= q.x[i + 1] + 3), p = pezzi(r); if (b - giu > corpo * 2.4 || p.length > nc || p.length < 2 || p.some((z) => col(z) < 0) || new Set(p.map(col)).size < p.length || !p.some((z) => valore(z.p.map((w) => w.t).join(" ")))) break; const n = q.y.length - 1; for (let c = 0; c < nc; c++) q.celle.push({ r: n, c, n: 1, m: 1, parole: p.filter((z) => col(z) === c).flatMap((z) => z.p) }); giu = b + corpo * 0.3; q.y.push(giu); q.dentro.push(...r); }
}
/** Tutte le tabelle della pagina, dall'alto in basso. `severa`: per Excel, scarta gli allineamenti che potrebbero essere solo impaginazione. */
export function tabelle(P, severa) {
  const t = conLinee(P, P.W); if (severa) for (const q of t) totali(q, P.parole, t); const prese = new Set(t.flatMap((q) => q.dentro)), resto = P.parole.filter((z) => !prese.has(z));
  // il testo che sta di fianco o sotto una tabella con linee si cerca a fasce, per non mescolarlo con lei
  const tagli = [0, ...t.flatMap((q) => [q.y[0], q.y.at(-1)]).sort((a, b) => a - b), P.H + 50]; for (let i = 0; i < tagli.length - 1; i++) { const z = resto.filter((w) => w.base > tagli[i] && w.base <= tagli[i + 1]); if (z.length) t.push(...senzaLinee(z, P.W, severa)); }
  for (const q of t) { const nc = q.x.length - 1; { const g = q.celle.filter((c) => c.m === 1 && c.parole.length).map((c) => Math.min(...c.parole.map((z) => z.base - z.c * 0.72)) - q.y[c.r] - (q.y[c.r + 1] - Math.max(...c.parole.map((z) => z.base + z.c * 0.05)))).filter((v) => Math.abs(v) > 5); q.va = !g.length ? "center" : mediana(g) < 0 ? "top" : "bottom"; } q.al = Array.from({ length: nc }, (_, c) => allinea(q.celle.filter((z) => z.c === c && z.n === 1 && z.r > 0), q.x[c], q.x[c + 1])); for (const c of q.celle) { c.t = testoDi(c.parole); c.b = c.parole.length > 0 && c.parole.every((z) => z.f.b); const x = [q.x[c.c] + 2, q.y[c.r] + 2, q.x[c.c + c.n] - 2, q.y[c.r + c.m] - 2], f = P.fondi.filter((s) => s.b[0] <= x[0] + 3 && s.b[1] <= x[1] + 3 && s.b[2] >= x[2] - 3 && s.b[3] >= x[3] - 3).at(-1); c.sfondo = f?.c && !/^F[A-F]F[A-F]F[A-F]$/.test(f.c) ? f.c : null; if (c.n > 1 || c.r === 0) { const l = c.n > 1 || !c.parole.length ? [] : q.celle.filter((z) => z.c === c.c && z.n === 1 && z.r > 0 && z.parole.length).map(orli), a = c.parole.length ? orli(c) : null; c.al = l.length && [0, 1].some((k) => Math.abs(mediana(l.map((z) => z[k])) - a[k]) < 3 && q.al[c.c] !== ["right", "left"][k]) ? q.al[c.c] : allinea([c], q.x[c.c], q.x[c.c + c.n]); } else c.al = q.al[c.c]; } }
  // tabella dentro il riquadro di un'altra, o vuota: via
  return t.filter((q) => q.celle.some((c) => c.t)).sort((a, b) => a.y[0] - b.y[0]);
}
