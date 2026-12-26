// Confronto fra due PDF: parole tolte e aggiunte, pagine abbinate, differenze che si vedono. Funziona nel worker e nei test.
import { diffArrays } from "diff";
import { parole } from "./pdf-segni.js";

const norma = (t) => t.normalize("NFC").replace(/[’‘`]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, "-");

/** Le parole di tutto il documento in ordine di lettura, con la posizione in frazioni della pagina. */
function leggi(d) {
  const tutte = [], pagine = [];
  for (let i = 0; i < d.countPages(); i++) {
    const p = d.loadPage(i), [x0, y0, x1, y1] = p.getBounds(), L = x1 - x0, A = y1 - y0, l = parole(p); p.destroy();
    pagine.push(l.length);
    for (const w of l) tutte.push({ t: norma(w[5]), grezzo: w[5], pag: i, riga: w[4], x: (w[0] - x0) / L, y: (w[1] - y0) / A, w: (w[2] - w[0]) / L, h: (w[3] - w[1]) / A });
  }
  return { tutte, pagine };
}
/** Un riquadro per riga attorno a un gruppo di parole. */
function riquadri(l) {
  const r = [];
  for (const q of l) {
    const u = r[r.length - 1];
    if (u && u.pag === q.pag && u.riga === q.riga) { const x1 = Math.max(u.x + u.w, q.x + q.w), y1 = Math.max(u.y + u.h, q.y + q.h); u.x = Math.min(u.x, q.x); u.y = Math.min(u.y, q.y); u.w = x1 - u.x; u.h = y1 - u.y; }
    else r.push({ pag: q.pag, riga: q.riga, x: q.x, y: q.y, w: q.w, h: q.h });
  }
  return r.map(({ riga, ...z }) => z);
}
const pezzo = (l) => (l.length ? { pag: l[0].pag, testo: l.map((q) => q.grezzo).join(" "), riquadri: riquadri(l) } : null);

/** Differenze fra le due liste di parole: modifiche e coppie di parole rimaste uguali. */
export function diffParole(a, b) {
  const passi = diffArrays(a.map((q) => q.t), b.map((q) => q.t), { timeout: 20000 });
  if (!passi) throw new Error("I due documenti sono troppo diversi e lunghi per confrontarli");
  const cambi = [], uguali = []; let i = 0, j = 0, tolte = [], aggiunte = [];
  const chiudi = () => { if (tolte.length || aggiunte.length) cambi.push({ prima: pezzo(tolte), dopo: pezzo(aggiunte) }); tolte = []; aggiunte = []; };
  for (const p of passi) {
    const n = p.value.length;
    if (p.removed) { tolte.push(...a.slice(i, i + n)); i += n; }
    else if (p.added) { aggiunte.push(...b.slice(j, j + n)); j += n; }
    else { chiudi(); for (let k = 0; k < n; k++) uguali.push([a[i + k], b[j + k]]); i += n; j += n; }
  }
  chiudi(); return { cambi, uguali };
}

/** Abbina le pagine senza cambiarne l'ordine, dando la preferenza a quelle più simili. `simile(i, j)` va da 0 a 1. */
export function abbina(na, nb, simile) {
  const v = Array.from({ length: na + 1 }, () => new Float64Array(nb + 1)), s = Array.from({ length: na }, (_, i) => Array.from({ length: nb }, (_, j) => simile(i, j) + 0.01));
  for (let i = na - 1; i >= 0; i--) for (let j = nb - 1; j >= 0; j--) v[i][j] = Math.max(v[i + 1][j], v[i][j + 1], v[i + 1][j + 1] + s[i][j]);
  const out = []; let i = 0, j = 0;
  while (i < na || j < nb) {
    if (i < na && j < nb && v[i][j] === v[i + 1][j + 1] + s[i][j]) out.push([i++, j++]);
    else if (i < na && (j >= nb || v[i][j] === v[i + 1][j])) out.push([i++, null]);
    else out.push([null, j++]);
  }
  return out;
}

/* ---- immagini in grigio ---- */
export function grigia(mupdf, d, i, largo) {
  const p = d.loadPage(i), [x0, y0, x1, y1] = p.getBounds(), k = Math.min(largo / (x1 - x0), Math.sqrt(4e6 / ((x1 - x0) * (y1 - y0)))), x = p.toPixmap(mupdf.Matrix.scale(k, k), mupdf.ColorSpace.DeviceGray, false, true);
  const w = x.getWidth(), h = x.getHeight(), st = x.getStride(), s = x.getPixels(), o = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) o.set(s.subarray(y * st, y * st + w), y * w);
  x.destroy(); p.destroy(); return { d: o, w, h };
}
/** La carta diventa bianca: due scansioni con luce diversa si possono paragonare. */
function sbianca(g) {
  const isto = new Uint32Array(256); for (const v of g.d) isto[v]++;
  let n = 0, c = 255; while (c > 0 && (n += isto[c]) < g.d.length * 0.2) c--;
  const k = 255 / Math.max(80, c), d = new Uint8Array(g.d.length); for (let i = 0; i < d.length; i++) d[i] = Math.min(255, g.d[i] * k);
  return { d, w: g.w, h: g.h };
}
const IDENTICA = { sx: 1, sy: 1, dx: 0, dy: 0 };
/** Porta `b` nel riquadro di `a`: un punto (u, v) di b finisce in (sx·u + dx, sy·v + dy). */
function riporta(b, W, H, { sx, sy, dx, dy }) {
  if (b.w === W && b.h === H && sx === 1 && sy === 1 && !dx && !dy) return b;
  const d = new Uint8Array(W * H).fill(255);
  for (let y = 0; y < H; y++) {
    const fy = (((y + 0.5) / H - dy) / sy) * b.h - 0.5; if (fy < -0.5 || fy > b.h - 0.5) continue;
    const y0 = Math.max(0, Math.floor(fy)), y1 = Math.min(b.h - 1, y0 + 1), ty = Math.max(0, fy - y0);
    for (let x = 0; x < W; x++) {
      const fx = (((x + 0.5) / W - dx) / sx) * b.w - 0.5; if (fx < -0.5 || fx > b.w - 0.5) continue;
      const x0 = Math.max(0, Math.floor(fx)), x1 = Math.min(b.w - 1, x0 + 1), tx = Math.max(0, fx - x0), r0 = y0 * b.w, r1 = y1 * b.w;
      d[y * W + x] = (b.d[r0 + x0] * (1 - tx) + b.d[r0 + x1] * tx) * (1 - ty) + (b.d[r1 + x0] * (1 - tx) + b.d[r1 + x1] * tx) * ty;
    }
  }
  return { d, w: W, h: H };
}
/** Scala e spostamento ricavati dalle parole uguali (coppie di centri [ua, va, ub, vb]). null se non bastano. */
export function daParole(punti) {
  if (punti.length < 6) return null;
  const retta = (l, a, b) => {
    const n = l.length, mx = l.reduce((t, p) => t + p[b], 0) / n, my = l.reduce((t, p) => t + p[a], 0) / n;
    let su = 0, giu = 0; for (const p of l) { su += (p[b] - mx) * (p[a] - my); giu += (p[b] - mx) ** 2; }
    const s = giu / n > 0.004 ? Math.max(0.8, Math.min(1.25, su / giu)) : 1; return [s, my - s * mx];
  };
  // si parte dallo spostamento più comune, poi si affina scartando le parole che non tornano (spostate davvero)
  const mediana = (v) => v.sort((x, y) => x - y)[v.length >> 1];
  let sx = 1, sy = 1, dx = mediana(punti.map((p) => p[0] - p[2])), dy = mediana(punti.map((p) => p[1] - p[3]));
  for (const soglia of [0.08, 0.03, 0.012]) {
    const l = punti.filter((p) => Math.abs(sx * p[2] + dx - p[0]) < soglia && Math.abs(sy * p[3] + dy - p[1]) < soglia); if (l.length < 6) break;
    [sx, dx] = retta(l, 0, 2); [sy, dy] = retta(l, 1, 3);
  }
  return { sx, sy, dx, dy };
}
/** Senza testo: cerca lo spostamento (fino al 3% circa) che fa combaciare meglio le due immagini. */
function cercaSpostamento(a, b) {
  const P = 4, w = Math.floor(a.w / P), h = Math.floor(a.h / P), R = Math.round(w * 0.03);
  let meglio = Infinity, qx = 0, qy = 0;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
    let s = 0; for (let y = R; y < h - R && s < meglio; y += 2) for (let x = R; x < w - R; x += 2) s += Math.abs(a.d[y * P * a.w + x * P] - b.d[(y - j) * P * b.w + (x - i) * P]);
    if (s < meglio || (s === meglio && Math.abs(i) + Math.abs(j) < Math.abs(qx) + Math.abs(qy))) { meglio = s; qx = i; qy = j; }
  }
  return { sx: 1, sy: 1, dx: (qx * P) / a.w, dy: (qy * P) / a.h };
}
/** Riquadri (in frazioni) delle zone diverse fra due immagini grigie della stessa misura. Tollera scarti di 2 punti. */
export function zoneDiverse(a, b, { soglia = 70, R = 2, C = 10 } = {}) {
  const { w, h } = a, nx = Math.ceil(w / C), ny = Math.ceil(h / C), conta = new Uint16Array(nx * ny), bordo = Math.round(w * 0.012);
  const assente = (v, g, x, y) => { for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.abs(v - g.d[(y + j) * w + x + i]) <= soglia) return false; return true; };
  for (let y = bordo + R; y < h - bordo - R; y++) for (let x = bordo + R; x < w - bordo - R; x++) {
    const i = y * w + x, p = a.d[i], q = b.d[i]; if (Math.abs(p - q) <= soglia) continue;
    if (assente(p, b, x, y) || assente(q, a, x, y)) conta[Math.floor(y / C) * nx + Math.floor(x / C)]++;
  }
  const acceso = (i) => conta[i] >= 6, visto = new Uint8Array(nx * ny), out = [];
  for (let s = 0; s < nx * ny; s++) {
    if (visto[s] || !acceso(s)) continue;
    let x0 = nx, y0 = ny, x1 = 0, y1 = 0, tot = 0; const pila = [s]; visto[s] = 1;
    while (pila.length) {
      const c = pila.pop(), x = c % nx, y = Math.floor(c / nx); tot += conta[c]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      // celle a un passo di distanza fanno parte della stessa zona
      for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const u = x + k, v = y + j; if (u < 0 || v < 0 || u >= nx || v >= ny) continue; const z = v * nx + u; if (!visto[z] && acceso(z)) { visto[z] = 1; pila.push(z); } }
    }
    if (tot >= 12) out.push({ x: (x0 * C) / w, y: (y0 * C) / h, w: Math.min(w - x0 * C, (x1 - x0 + 1) * C) / w, h: Math.min(h - y0 * C, (y1 - y0 + 1) * C) / h });
  }
  return out;
}

/** Il confronto del testo e l'abbinamento delle pagine. `punti[k]` serve poi a sovrapporre la coppia k. */
export function confronta(mupdf, da, db) {
  const a = leggi(da), b = leggi(db), { cambi, uguali } = diffParole(a.tutte, b.tutte);
  const comuni = new Map(); for (const [p, q] of uguali) { const k = p.pag + " " + q.pag; let l = comuni.get(k); if (!l) comuni.set(k, (l = [])); l.push([p.x + p.w / 2, p.y + p.h / 2, q.x + q.w / 2, q.y + q.h / 2]); }
  const mini = new Map(), piccola = (d, lato, i) => { const k = lato + i; if (!mini.has(k)) { const g = sbianca(grigia(mupdf, d, i, 64)); mini.set(k, riporta(g, 48, 64, IDENTICA)); } return mini.get(k); };
  const coppie = abbina(a.pagine.length, b.pagine.length, (i, j) => {
    if (a.pagine[i] && b.pagine[j]) return (2 * (comuni.get(i + " " + j)?.length || 0)) / (a.pagine[i] + b.pagine[j]);
    const x = piccola(da, "a", i).d, y = piccola(db, "b", j).d; let s = 0; for (let k = 0; k < x.length; k++) s += Math.abs(x[k] - y[k]); return Math.max(0, 1 - s / x.length / 32);
  });
  return {
    coppie, cambi, punti: coppie.map(([i, j]) => comuni.get(i + " " + j) || []),
    senzaTesto: { a: a.pagine.flatMap((n, i) => (n ? [] : [i])), b: b.pagine.flatMap((n, i) => (n ? [] : [i])) },
  };
}
/** Le zone che si vedono diverse fra la pagina i di `da` e la j di `db`: nelle coordinate di ciascuna. */
export function confrontaPagine(mupdf, da, db, i, j, punti = [], largo = 900) {
  const a = sbianca(grigia(mupdf, da, i, largo)), b = sbianca(grigia(mupdf, db, j, largo));
  const t = daParole(punti) || cercaSpostamento(a, riporta(b, a.w, a.h, IDENTICA));
  const zone = zoneDiverse(a, riporta(b, a.w, a.h, t));
  return { zone, zoneB: zone.map((z) => ({ x: (z.x - t.dx) / t.sx, y: (z.y - t.dy) / t.sy, w: z.w / t.sx, h: z.h / t.sy })) };
}
