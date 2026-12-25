// Scontrino ripreso scorrendo: ogni fotogramma diventa una striscia dritta (bordi laterali paralleli),
// poi le strisce si allineano solo in verticale. Niente deriva di lato, e i disegni ripetuti non confondono
// perché fra un fotogramma e l'altro ci si sposta di poco.

const otsu = (v) => {
  const c = new Float64Array(256); for (let i = 0; i < v.length; i++) c[v[i]]++;
  let tot = 0; for (let x = 0; x < 256; x++) tot += x * c[x];
  let na = 0, sa = 0, best = 0, t = 0, stacco = 0;
  for (let x = 0; x < 256; x++) { na += c[x]; sa += x * c[x]; const nb = v.length - na; if (!na || !nb) continue; const d = (tot - sa) / nb - sa / na, q = na * nb * d * d; if (q > best) { best = q; t = (sa / na + (tot - sa) / nb) / 2; stacco = d; } }
  return { t, stacco };
};

/** Maschera della carta: su legno e piani caldi conta il colore (la carta non è gialla), altrimenti la chiarezza. */
function maschera(cv, rgba, w, h, M) {
  const n = w * h, caldo = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) caldo[i] = Math.max(0, Math.min(255, rgba[j] - rgba[j + 2]));
  let s = otsu(caldo), dentro;
  let dentroCaldo = s.stacco > 28;
  if (dentroCaldo) dentro = (i) => caldo[i] < s.t;
  else { const c = new Uint8Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) c[i] = Math.min(rgba[j], rgba[j + 1], rgba[j + 2]); s = otsu(c); if (s.stacco < 30) return null; dentro = (i) => c[i] > s.t; }
  const caldoVale = dentroCaldo, soglia = s.t;
  const b = M(new cv.Mat(h, w, cv.CV_8UC1)); for (let i = 0; i < n; i++) b.data[i] = dentro(i) ? 255 : 0;
  const nucleo = (l) => M(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(l, l))), u = (x) => 2 * Math.round((w * x) / 2) + 1;
  cv.morphologyEx(b, b, cv.MORPH_CLOSE, nucleo(u(0.045))); cv.morphologyEx(b, b, cv.MORPH_OPEN, nucleo(u(0.02)));
  return { b, caldo: caldoVale, soglia };
}

// retta x = p*y + q che ignora i punti fuori posto (pieghe, riflessi)
function retta(ys, xs) {
  let tieni = xs.map(() => true), p = 0, q = 0;
  for (let giro = 0; giro < 4; giro++) {
    let n = 0, my = 0, mx = 0; ys.forEach((y, i) => { if (tieni[i]) { n++; my += y; mx += xs[i]; } }); my /= n; mx /= n;
    let a = 0, b = 0; ys.forEach((y, i) => { if (tieni[i]) { a += (y - my) * (xs[i] - mx); b += (y - my) ** 2; } }); p = b ? a / b : 0; q = mx - p * my;
    const e = ys.map((y, i) => Math.abs(p * y + q - xs[i])), soglia = Math.max(3, [...e].sort((x, y) => x - y)[Math.floor(e.length * 0.7)]);
    tieni = e.map((v) => v < soglia);
  }
  return (y) => p * y + q;
}

/** Dove sta la carta in un fotogramma: trapezio [y0, y1, sinistra e destra in alto e in basso]. Null se non si vede. */
export function sagoma(cv, rgba, w, h) {
  const usati = [], M = (m) => (usati.push(m), m);
  try {
    const m = maschera(cv, rgba, w, h, M); if (!m) return null; const b = m.b;
    const et = M(new cv.Mat()), st = M(new cv.Mat()), ce = M(new cv.Mat()), n = cv.connectedComponentsWithStats(b, et, st, ce);
    let top = 0, area = 0; for (let i = 1; i < n; i++) { const a = st.data32S[i * 5 + 4]; if (a > area) { area = a; top = i; } }
    if (area < w * h * 0.12) return null;
    const e = et.data32S, sx = new Int32Array(h).fill(-1), dx = new Int32Array(h).fill(-1);
    for (let y = 0; y < h; y++) { let n = 0, a = -1, z = -1; for (let x = 0; x < w; x++) if (e[y * w + x] === top) { if (a < 0) a = x; z = x; n++; } if (n > w * 0.2) { sx[y] = a; dx[y] = z; } }
    let y0 = 0, y1 = h - 1; while (y0 < h && sx[y0] < 0) y0++; while (y1 > y0 && sx[y1] < 0) y1--;
    if (y1 - y0 < h * 0.3) return null;
    const ys = [], l = [], r = []; for (let y = y0 + 8; y < y1 - 8; y += 4) if (sx[y] >= 0) { ys.push(y); l.push(sx[y]); r.push(dx[y]); }
    const s = retta(ys, l), d = retta(ys, r);
    return { y0, y1, caldo: m.caldo, soglia: m.soglia, a: s(y0), c: d(y0), e: d(y1), f: s(y1), largo: (d(y0) - s(y0) + d(y1) - s(y1)) / 2 };
  } finally { usati.forEach((m) => m.delete()); }
}

/** Ritaglia e raddrizza la carta a larghezza W. `su` = riga della striscia in cui comincia lo schermo.
 * I lati di uno scontrino non sono mai dritti (pieghe, carta arricciata): dopo la prospettiva ogni riga
 * viene tirata da bordo a bordo, così il tavolo non resta ai margini. */
export function striscia(cv, rgba, w, h, s, W) {
  const H = Math.round(((s.y1 - s.y0) * W) / s.largo), m = Math.round(W * 0.07), LW = W + 2 * m, src = cv.matFromImageData({ data: rgba, width: w, height: h });
  const da = cv.matFromArray(4, 1, cv.CV_32FC2, [s.a, s.y0, s.c, s.y0, s.e, s.y1, s.f, s.y1]), a = cv.matFromArray(4, 1, cv.CV_32FC2, [m, 0, m + W, 0, m + W, H, m, H]), M = cv.getPerspectiveTransform(da, a), out = new cv.Mat();
  cv.warpPerspective(src, out, M, new cv.Size(LW, H), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(255, 255, 255, 255));
  const d = out.data, carta = s.caldo ? (p) => d[p] - d[p + 2] < s.soglia : (p) => Math.min(d[p], d[p + 1], d[p + 2]) > s.soglia;
  const corsa = Math.max(3, Math.round(W * 0.012)), lim = m + Math.round(W * (s.caldo ? 0.12 : 0.05));
  const bordo = (y, verso) => { let n = 0; for (let k = 0; k <= lim; k++) { const x = verso > 0 ? k : LW - 1 - k; if (carta((y * LW + x) * 4)) { if (++n >= corsa) return x - verso * (n - 1); } else n = 0; } return NaN; };
  const L = new Float32Array(H), R = new Float32Array(H); for (let y = 0; y < H; y++) { L[y] = bordo(y, 1); R[y] = bordo(y, -1); }
  // righe senza bordo, o col bordo che salta rispetto a quelle attorno (piega, riflesso): valgono le vicine
  const regolare = (v, nominale) => { let u = nominale; for (let y = 0; y < H; y++) if (Number.isNaN(v[y])) v[y] = u; else u = v[y]; const g = Math.round(W * 0.2), soglia = W * 0.02, o = v.slice(); for (let y = 0; y < H; y += 1) { const z = []; for (let j = Math.max(0, y - g); j < Math.min(H, y + g + 1); j += 8) z.push(v[j]); z.sort((a, b) => a - b); const c = z[z.length >> 1]; if (Math.abs(v[y] - c) > soglia) o[y] = c; } return o; };
  const liscia = (v) => { const g = Math.round(W * 0.04), med = new Float32Array(H), o = new Float32Array(H); for (let y = 0; y < H; y++) med[y] = [...v.subarray(Math.max(0, y - g), Math.min(H, y + g + 1))].sort()[Math.min(g, (Math.min(H, y + g + 1) - Math.max(0, y - g)) >> 1)]; let t = 0, n = 0; for (let y = 0; y < H + g; y++) { if (y < H) { t += med[y]; n++; } if (y > 2 * g) { t -= med[y - 2 * g - 1]; n--; } if (y >= g) o[y - g] = t / n; } return o; };
  const sx = liscia(regolare(L, m)), dx = liscia(regolare(R, m + W - 1)), data = new Uint8ClampedArray(W * H * 4), inset = W * 0.004;
  for (let y = 0; y < H; y++) { const x0 = sx[y] + inset, passo = (dx[y] - inset - x0) / (W - 1); for (let x = 0; x < W; x++) { const u = Math.max(0, Math.min(LW - 1.001, x0 + x * passo)), i = u | 0, f = u - i, p = (y * LW + i) * 4, o = (y * W + x) * 4; for (let z = 0; z < 4; z++) data[o + z] = d[p + z] * (1 - f) + d[p + 4 + z] * f; } }
  [src, da, a, M, out].forEach((x) => x.delete());
  return { data, w: W, h: H, su: (s.y0 * W) / s.largo };
}

// dettagli senza luci e ombre, su una striscia larga LT
export const LT = 360;
export function dettagli(cv, s) {
  const src = cv.matFromImageData({ data: s.data, width: s.w, height: s.h }), g = new cv.Mat(), p = new cv.Mat(), m = new cv.Mat();
  cv.cvtColor(src, g, cv.COLOR_RGBA2GRAY); const h = Math.round((s.h * LT) / s.w); cv.resize(g, p, new cv.Size(LT, h), 0, 0, cv.INTER_AREA); cv.GaussianBlur(p, m, new cv.Size(0, 0), 6);
  const d = new Float32Array(LT * h); let q = 0; for (let i = 0; i < d.length; i++) d[i] = p.data[i] - m.data[i];
  for (let y = 1; y < h - 1; y += 2) for (let x = 11; x < LT - 11; x += 2) { const i = y * LT + x, l = 4 * d[i] - d[i - 1] - d[i + 1] - d[i - LT] - d[i + LT]; q += l * l; }
  [src, g, p, m].forEach((x) => x.delete());
  return { d, h, su: (s.su * LT) / s.w, nitido: q / (LT * h) };
}

/** Posizione (riga di pagina della cima) di `b` rispetto ad `a`, cercata vicino a quella attesa. */
export function sposta(cv, a, posA, b, attesa, raggio = 60) {
  const L = Math.min(300, Math.floor(a.h / 2)), ya = Math.floor((a.h - L) / 2), exp = ya + posA - attesa;
  const lo = Math.max(0, Math.floor(exp - raggio)), hi = Math.min(b.h, Math.ceil(exp + raggio + L)); if (hi - lo < L + 3) return { pos: attesa, voto: 0 };
  const t = cv.matFromArray(L, LT - 22, cv.CV_32FC1, Array.from({ length: L * (LT - 22) }, (_, i) => a.d[(ya + Math.floor(i / (LT - 22))) * LT + 11 + (i % (LT - 22))]));
  const z = cv.matFromArray(hi - lo, LT, cv.CV_32FC1, b.d.subarray(lo * LT, hi * LT)), r = new cv.Mat(); cv.matchTemplate(z, t, r, cv.TM_CCOEFF_NORMED);
  const v = r.data32F, C = r.cols; let m = 0; for (let i = 1; i < v.length; i++) if (v[i] > v[m]) m = i;
  const j = Math.floor(m / C), x = m % C; let fino = 0; if (j > 0 && j < r.rows - 1) { const u = v[(j - 1) * C + x], c = v[m], g = v[(j + 1) * C + x], den = u - 2 * c + g; if (den) fino = (0.5 * (u - g)) / den; }
  const voto = v[m]; [t, z, r].forEach((q) => q.delete());
  return { pos: posA + ya - (lo + j + fino), voto };
}

/** Segue lo scorrimento un fotogramma alla volta: tiene le posizioni e sceglie i fotogrammi da usare. */
export function nuovoPercorso() { return { pos: [], info: [], chiave: null, prima: null, vel: 4, incerti: 0 }; }
export function segui(cv, P, f) {
  if (!P.info.length) { P.chiave = P.prima = { f, pos: 0 }; P.pos.push(0); P.info.push({ h: f.h, nitido: f.nitido }); return 0; }
  const ultima = P.pos[P.pos.length - 1], attesa = ultima + P.vel;
  let r = sposta(cv, P.chiave.f, P.chiave.pos, f, attesa);
  if (r.voto < 0.6) { const q = sposta(cv, P.prima.f, P.prima.pos, f, attesa); if (q.voto > r.voto) r = q; }
  const pos = r.voto < 0.45 ? attesa : r.pos; if (r.voto < 0.45) P.incerti++;
  P.vel = 0.6 * P.vel + 0.4 * Math.max(-25, Math.min(35, pos - ultima));
  P.pos.push(pos); P.info.push({ h: f.h, nitido: f.nitido }); P.prima = { f, pos };
  if (Math.abs(pos - P.chiave.pos) > 100 && r.voto > 0.6) P.chiave = { f, pos };
  return pos;
}
/** I fotogrammi da cucire: il più nitido a ogni passo di avanzamento. */
export function chiavi(P, passo = 220) {
  const n = P.pos.length, k = [0];
  while (k[k.length - 1] < n - 1) {
    const u = k[k.length - 1], da = P.pos[u]; let best = -1;
    for (let i = u + 1; i < n; i++) { const d = P.pos[i] - da; if (d > passo * 0.7 && d < passo * 1.25 && (best < 0 || P.info[i].nitido > P.info[best].nitido)) best = i; }
    if (best < 0) { best = P.pos.findIndex((p, i) => i > u && p - da >= passo * 1.25); if (best < 0) { if (P.pos[n - 1] - da > 15) k.push(n - 1); break; } }
    k.push(best);
  }
  return k;
}

/** Legame fine fra due strisce: riga_a = m[0]*y + m[1]*x + m[2] (in pixel della striscia). `d` è lo spostamento stimato. */
export function legame(cv, a, b, d) {
  const punti = (s) => { const src = cv.matFromImageData({ data: s.data, width: s.w, height: s.h }), g = new cv.Mat(), orb = new cv.ORB(3000), k = new cv.KeyPointVector(), des = new cv.Mat(), no = new cv.Mat(); cv.cvtColor(src, g, cv.COLOR_RGBA2GRAY); orb.detectAndCompute(g, no, k, des); const p = []; for (let i = 0; i < k.size(); i++) p.push(k.get(i).pt); [src, g, orb, k, no].forEach((x) => x.delete()); return { p, des }; };
  const A = punti(a), B = punti(b), l = [], bf = new cv.BFMatcher(cv.NORM_HAMMING, false), m = new cv.DMatchVectorVector();
  if (A.des.rows > 2 && B.des.rows > 2) bf.knnMatch(B.des, A.des, m, 8);
  for (let i = 0; i < m.size(); i++) { const v = m.get(i); for (let j = 0; j < v.size(); j++) { const q = v.get(j), pb = B.p[q.queryIdx], pa = A.p[q.trainIdx]; if (q.distance < 64 && Math.abs(pa.x - pb.x) < a.w * 0.07 && Math.abs(pa.y - pb.y - d) < a.w * 0.1) { l.push([pb.y, pb.x, pa.y, pa.x]); break; } } v.delete(); }
  [A.des, B.des, bf, m].forEach((x) => x.delete());
  const risolvi = (s) => { const M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; for (const [y, x, Y] of s) { const r = [y, x, 1, Y]; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) M[i][j] += r[i] * r[j]; }
    for (let i = 0; i < 3; i++) { if (Math.abs(M[i][i]) < 1e-9) return null; for (let k = 0; k < 3; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j]; } } return M.map((r, i) => r[3] / r[i]); };
  const vicini = (z) => l.filter(([y, x, Y]) => Math.abs(z[0] * y + z[1] * x + z[2] - Y) < 3);
  let best = [], seme = 1; const caso = () => l[(seme = (seme * 48271) % 2147483647) % l.length];
  if (l.length >= 12) for (let t = 0; t < 600; t++) { const z = risolvi([caso(), caso(), caso()]); if (!z || !(z[0] > 0.93 && z[0] < 1.07 && Math.abs(z[1]) < 0.05)) continue; const v = vicini(z); if (v.length > best.length) best = v; }
  if (best.length < 10) return { y: [1, 0, d], x: [1, 0, 0] };
  // di lato: x_a = p*x + q*y + r, dagli stessi punti
  const x = risolvi(best.map(([y, x, , X]) => [x, y, X])) || [1, 0, 0];
  return { y: risolvi(best), x };
}

/** Cuce le strisce chiave in una pagina. `prendi(i)` dà la striscia i-esima: in memoria ne restano due. */
export async function cuci(cv, k, pos, prendi) {
  const mappe = [[1, 0, 0]], lati = [null], lim = []; let prima = await prendi(k[0]); const W = prima.w, scala = W / LT;
  lim.push([0, prima.h]);
  for (let n = 1; n < k.length; n++) {
    const s = await prendi(k[n]), d = (pos[k[n]] - pos[k[n - 1]]) * scala, l = legame(cv, prima, s, d), z = l.y, [A, C, B] = mappe[n - 1];
    const m = [Math.max(0.9, Math.min(1.1, A * z[0])), Math.max(-0.04, Math.min(0.04, A * z[1] + C)), A * z[2] + B]; mappe.push(m); lati.push(l.x);
    lim.push([m[2] + Math.min(0, m[1] * W), m[0] * s.h + m[2] + Math.max(0, m[1] * W)]); prima = s;
  }
  const alto = Math.floor(Math.min(...lim.map((x) => x[0]))), N = Math.min(Math.ceil(Math.max(...lim.map((x) => x[1]))) - alto, Math.floor(13e6 / W));
  const out = new Uint8ClampedArray(W * N * 4).fill(255); let fine = 0;
  for (let n = 0; n < k.length; n++) {
    const s = await prendi(k[n]), [a, c, b] = mappe[n], lx = lati[n]; let taglio = 0;
    // lo scarto di lato si corregge alla giuntura e si spegne scendendo, così non si accumula
    const riga = (y, to, o) => {
      const peso = lx ? Math.max(0, Math.min(1, 1 - (y - taglio) / (W * 0.5))) : 0;
      for (let x = 0; x < W; x++) {
        const v = Math.max(0, Math.min(s.h - 1.001, (y + alto - b - c * x) / a)), j = v | 0, f = v - j;
        const u = peso ? Math.max(0, Math.min(W - 1.001, x - peso * (((lx[0] - 1) * x + lx[1] * v + lx[2]) / lx[0]))) : x, i = u | 0, g = u - i, p = (j * W + i) * 4, q = p + W * 4, di = g ? 4 : 0;
        for (let z = 0; z < 4; z++) to[o + x * 4 + z] = (s.data[p + z] * (1 - g) + s.data[p + di + z] * g) * (1 - f) + (s.data[q + z] * (1 - g) + s.data[q + di + z] * g) * f;
      }
    };
    const i0 = Math.max(0, Math.floor(lim[n][0] - alto)), i1 = Math.min(N, Math.ceil(lim[n][1] - alto));
    if (!n) { for (let y = i0; y < i1; y++) riga(y, out, y * W * 4); fine = i1; continue; }
    // giuntura: la riga dove le due foto si assomigliano di più, lontano dai bordi
    const da = i0 + 40, a1 = Math.min(fine, i1) - 40; taglio = Math.max(i0, fine - 10);
    if (a1 - da > 30) {
      const t = new Uint8ClampedArray(W * 4), diff = new Float32Array(a1 - da); let scelto = taglio;
      for (let y = da; y < a1; y++) { taglio = y; riga(y, t, 0); let e = 0; for (let x = 0; x < W * 4; x += 12) e += Math.abs(t[x] - out[y * W * 4 + x]); diff[y - da] = e / (W / 3); }
      const centro = (lim[n - 1][0] + lim[n - 1][1] + lim[n][0] + lim[n][1]) / 4 - alto; let best = 1e9;
      for (let i = 0; i < diff.length; i++) { let e = 0, q = 0; for (let j = Math.max(0, i - 15); j < Math.min(diff.length, i + 16); j++) { e += diff[j]; q++; } const v = e / q + Math.abs(da + i - centro) * 0.012; if (v < best) { best = v; scelto = da + i; } }
      taglio = scelto;
    }
    const f = 12, t = new Uint8ClampedArray(W * 4);
    for (let y = Math.max(i0, taglio - f); y < i1; y++) { const al = Math.min(1, (y - (taglio - f)) / (2 * f)); if (al >= 1) riga(y, out, y * W * 4); else { riga(y, t, 0); for (let x = 0; x < W * 4; x++) out[y * W * 4 + x] = out[y * W * 4 + x] * (1 - al) + t[x] * al; } }
    fine = Math.max(fine, i1);
  }
  return { data: out.subarray(0, W * fine * 4), w: W, h: fine };
}
