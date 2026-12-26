// Cerca il foglio: una piccola rete neurale indica i quattro angoli, poi ogni lato si aggancia al bordo vero.
// `rete(rgba, w, h)` riceve pixel RGBA e restituisce { p: 4 punti 0..1 (alto-sx, alto-dx, basso-dx, basso-sx), s: sicurezza 0..1 }.
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const area = (p) => Math.abs(p.reduce((t, a, i) => { const b = p[(i + 1) % 4]; return t + a.x * b.y - b.x * a.y; }, 0)) / 2;
/** Un quadrilatero plausibile: convesso, non minuscolo, senza angoli schiacciati. */
export function sensato(p, w, h) {
  if (area(p) < w * h * 0.03) return false; let segno = 0;
  for (let i = 0; i < 4; i++) {
    const a = p[(i + 3) % 4], b = p[i], c = p[(i + 1) % 4], ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y, z = (ux * vy - uy * vx) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1);
    if (Math.abs(z) < 0.45 || (segno && Math.sign(z) !== segno)) return false; segno = Math.sign(z);
  }
  return true;
}
/** Quanto due quadrilateri si discostano, rispetto alla diagonale. */
export const scarto = (a, b, diag) => Math.max(...a.map((p, i) => dist(p, b[i]))) / diag;

const ritaglia = (d, w, x0, y0, cw, ch) => { const o = new Uint8ClampedArray(cw * ch * 4); for (let y = 0; y < ch; y++) o.set(d.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4); return o; };

/** Aggancia un lato al bordo reale: misura lo stacco di colore fra dentro e fuori, poi cerca la retta con più consensi. */
function lato(d, w, h, a, b, cx, cy, R) {
  const L = dist(a, b), tx = (b.x - a.x) / L, ty = (b.y - a.y) / L; let nx = -ty, ny = tx;
  if ((cx - a.x) * nx + (cy - a.y) * ny < 0) { nx = -nx; ny = -ny; } // la normale guarda dentro il foglio
  const N = Math.max(12, Math.min(48, Math.round(L / 9))), S = 5, T = 2 * R + 1, pt = [], P = new Float32Array((T + 2 * S) * 3);
  for (let i = 0; i < N; i++) {
    const s = L * (0.04 + (0.92 * i) / (N - 1)), ox = a.x + tx * s, oy = a.y + ty * s, prof = new Float32Array(T); let fuori = 0;
    for (let k = 0; k < T + 2 * S; k++) {
      const t = k - R - S; let x = ox + nx * t, y = oy + ny * t; if (x < 0 || y < 0 || x > w - 1 || y > h - 1) { x = Math.max(0, Math.min(w - 1, x)); y = Math.max(0, Math.min(h - 1, y)); }
      const x0 = Math.min(w - 2, x | 0), y0 = Math.min(h - 2, y | 0), fx = x - x0, fy = y - y0, j = (y0 * w + x0) * 4;
      for (let c = 0; c < 3; c++) P[k * 3 + c] = (d[j + c] * (1 - fx) + d[j + 4 + c] * fx) * (1 - fy) + (d[j + w * 4 + c] * (1 - fx) + d[j + w * 4 + 4 + c] * fx) * fy;
    }
    for (let k = 0; k < T; k++) { // media di S pixel dentro meno media di S pixel fuori
      let v = 0; for (let c = 0; c < 3; c++) { let q = 0; for (let z = 0; z < S; z++) q += P[(k + S + 1 + z) * 3 + c] - P[(k + S - 1 - z) * 3 + c]; v += Math.abs(q) / S; }
      prof[k] = v / 3;
    }
    const cime = []; for (let k = 1; k < T - 1; k++) if (prof[k] > 5 && prof[k] >= prof[k - 1] && prof[k] > prof[k + 1]) cime.push({ s, t: k - R, f: prof[k] });
    cime.sort((p, q) => q.f - p.f).slice(0, 4).forEach((c) => pt.push(c));
  }
  if (pt.length < N * 0.4) return { a, b, forza: 0 };
  const peso = (f) => Math.min(1, f / 28); let best = null; const tol = 1.6;
  for (let i = 0; i < pt.length; i++) for (let j = i + 1; j < pt.length; j++) {
    const p = pt[i], q = pt[j]; if (q.s - p.s < L * 0.3) continue; const m = (q.t - p.t) / (q.s - p.s); if (Math.abs(m) > 0.16) continue;
    const c = p.t - m * p.s, visti = new Map(); for (const z of pt) if (Math.abs(z.t - (m * z.s + c)) < tol) { const o = visti.get(z.s); if (!o || z.f > o.f) visti.set(z.s, z); }
    let v = 0; for (const z of visti.values()) v += peso(z.f); const meta = m * L * 0.5 + c; v = (v / N) * (1 - (meta > 0 ? 0.36 : 0.16) * (Math.abs(meta) / R));
    if (!best || v > best.v) best = { v, z: [...visti.values()] };
  }
  if (!best || best.v < 0.62) return { a, b, forza: best ? best.v * 0.7 : 0 }; // bordo coperto o confuso: meglio la rete
  let sw = 0, ss = 0, st = 0, sss = 0, sst = 0; for (const z of best.z) { const k = peso(z.f); sw += k; ss += k * z.s; st += k * z.t; sss += k * z.s * z.s; sst += k * z.s * z.t; }
  const D = sw * sss - ss * ss, m = D ? (sw * sst - ss * st) / D : 0, c = (st - m * ss) / sw, in_ = (s) => ({ x: a.x + tx * s + nx * (m * s + c), y: a.y + ty * s + ny * (m * s + c) });
  return { a: in_(0), b: in_(L), forza: best.v };
}
const incrocio = (r, s) => { const x1 = r.a.x, y1 = r.a.y, x2 = r.b.x, y2 = r.b.y, x3 = s.a.x, y3 = s.a.y, x4 = s.b.x, y4 = s.b.y, D = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4); if (Math.abs(D) < 1e-6) return null; const p = x1 * y2 - y1 * x2, q = x3 * y4 - y3 * x4; return { x: (p * (x3 - x4) - (x1 - x2) * q) / D, y: (p * (y3 - y4) - (y1 - y2) * q) / D }; };

/** Aggancia i quattro lati. `raggio` è quanto lontano cercare, in frazione della diagonale. */
export function aggancia(d, w, h, p, raggio = 0.03) {
  const diag = Math.hypot(w, h), R = Math.max(4, Math.round(diag * raggio)), cx = p.reduce((t, q) => t + q.x / 4, 0), cy = p.reduce((t, q) => t + q.y / 4, 0);
  const l = p.map((a, i) => lato(d, w, h, a, p[(i + 1) % 4], cx, cy, R)), q = p.map((o, i) => incrocio(l[(i + 3) % 4], l[i]) || o);
  const lim = q.map((z) => ({ x: Math.max(0, Math.min(w, z.x)), y: Math.max(0, Math.min(h, z.y)) })), ok = sensato(lim, w, h) && scarto(lim, p, diag) < raggio * 2.4;
  return { p: ok ? lim : p, forza: l.reduce((t, z) => t + z.forza, 0) / 4, lati: l.map((z) => z.forza) };
}

/** Ricerca completa (per lo scatto): più passate della rete, aggancio, scelta del risultato con i bordi più netti.
 * `guida` è il rettangolo mostrato in anteprima: il risultato può solo rifinirlo, mai saltare altrove. */
export async function cercaFoglio(d, w, h, rete, guida, altri = []) {
  const diag = Math.hypot(w, h), cand = []; let sicuro = 0;
  const metti = (p, base) => { if (!sensato(p, w, h)) return; for (const r of [0.025, 0.05]) { const a = aggancia(d, w, h, p, r), bd = diag * 0.02; a.lati = a.lati.map((f, i) => { const q = a.p[i], z = a.p[(i + 1) % 4], fuori = (k, L) => (q[k] < bd && z[k] < bd) || (q[k] > L - bd && z[k] > L - bd); return fuori('x', w) || fuori('y', h) ? Math.max(f, 0.8) : f; }); a.forza = a.lati.reduce((t, f) => t + f / 4, 0); // un lato fuori inquadratura non ha bordo da mostrare
    cand.push({ ...a, v: a.forza * 0.7 + Math.min(...a.lati) * 0.3 + base }); } };
  const passa = async (x0, y0, x1, y1, base) => {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(w, Math.ceil(x1)); y1 = Math.min(h, Math.ceil(y1)); const cw = x1 - x0, ch = y1 - y0; if (cw < 40 || ch < 40) return null;
    const r = await rete(cw === w && ch === h ? d : ritaglia(d, w, x0, y0, cw, ch), cw, ch), p = r.p.map(([x, y]) => ({ x: x0 + x * cw, y: y0 + y * ch })); if (r.s <= 0.5 || !sensato(p, w, h)) return null;
    const k = diag * 0.008; if (p.some((q) => (x0 > 2 && q.x < x0 + k) || (y0 > 2 && q.y < y0 + k) || (x1 < w - 2 && q.x > x1 - k) || (y1 < h - 2 && q.y > y1 - k))) return null; // il foglio esce dal ritaglio: non è quello intero
    sicuro = Math.max(sicuro, r.s); metti(p, base + (r.s - 1) * 0.3); return p;
  };
  if (guida) {
    metti(guida, 0.08); const c = cand.reduce((a, z) => (!a || z.v > a.v ? z : a), null);
    if (c && Math.min(...c.lati) > 0.8 && scarto(c.p, guida, diag) < 0.03) return { punti: c.p, forza: c.forza, lati: c.lati, sicuro: 1 }; // l'anteprima l'aveva già preso bene: non serve rifare la ricerca
  }
  let seme = (await passa(0, 0, w, h, 0)) || guida;
  // niente o poco sicuro (buio, più fogli, mani): riprova guardando più da vicino
  const migliore = () => cand.reduce((a, c) => ((!guida || scarto(c.p, guida, diag) < 0.07) && (!a || c.v > a.v) ? c : a), null), debole = () => !migliore() || Math.min(...migliore().lati) < 0.5;
  if (debole()) for (const [a, b, c, e] of [[0.1, 0.1, 0.9, 0.9], [0, 0.18, 1, 0.92], [0.05, 0.05, 0.95, 0.8], [0.2, 0.2, 0.8, 0.8]]) { const p = await passa(w * a, h * b, w * c, h * e, -0.02); seme ||= p; if (!debole()) break; }
  seme = migliore()?.p || guida || seme;
  if (seme) {
    const X = seme.map((q) => q.x), Y = seme.map((q) => q.y), a = Math.min(...X), b = Math.min(...Y), c = Math.max(...X), e = Math.max(...Y);
    for (const m of [0.1, 0.22]) await passa(a - (c - a) * m, b - (e - b) * m, c + (c - a) * m, e + (e - b) * m, 0.02);
    // contorni classici: valgono solo se somigliano a quello che ha visto la rete
    seme = migliore()?.p || seme; altri.map((q) => ({ q, z: scarto(q, seme, diag) })).filter((o) => o.z < 0.16 && area(o.q) > area(seme) * 0.75).sort((x, y) => x.z - y.z).slice(0, 6).forEach(({ q, z }) => metti(q, 0.01 - z * 0.5));
  } else { // la rete non vede nulla: un contorno classico passa solo se ha quattro lati netti e non tocca il bordo
    const m = diag * 0.012; altri.filter((q) => q.every((z) => z.x > m && z.y > m && z.x < w - m && z.y < h - m)).slice(0, 12).forEach((q) => metti(q, 0)); const c = migliore(); if (!c || Math.min(...c.lati) < 0.75) return null;
  }
  const c = migliore() || (guida && { p: guida, forza: 0, lati: [0, 0, 0, 0] }); return c && { punti: c.p, forza: c.forza, lati: c.lati, sicuro };
}

/** Ricerca veloce per l'anteprima. `prec` è il risultato precedente: se la rete perde il foglio, lo cerca lì attorno. */
export async function vediFoglio(d, w, h, rete, prec) {
  const vista = async (x0, y0, x1, y1) => { x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, x1 | 0); y1 = Math.min(h, y1 | 0); const cw = x1 - x0, ch = y1 - y0; if (cw < 40 || ch < 40) return null; const r = await rete(cw === w && ch === h ? d : ritaglia(d, w, x0, y0, cw, ch), cw, ch), p = r.p.map(([x, y]) => ({ x: x0 + x * cw, y: y0 + y * ch })); return r.s > 0.6 && sensato(p, w, h) ? { p, s: r.s } : null; };
  const attorno = (p, m) => { const X = p.map((q) => q.x), Y = p.map((q) => q.y), a = Math.min(...X), b = Math.min(...Y), c = Math.max(...X), e = Math.max(...Y); return vista(a - (c - a) * m, b - (e - b) * m, c + (c - a) * m, e + (e - b) * m); };
  const r = (await vista(0, 0, w, h)) || (prec ? await attorno(prec, 0.2) : await vista(w * 0.1, h * 0.1, w * 0.9, h * 0.9)); if (!r) return null;
  const diag = Math.hypot(w, h), uno = aggancia(d, w, h, r.p, 0.025), v = (a) => a.forza * 0.7 + Math.min(...a.lati) * 0.3; if (v(uno) > 0.85) return { punti: uno.p, forza: uno.forza };
  const z = await attorno(r.p, 0.12), due = z && scarto(z.p, r.p, diag) < 0.15 ? aggancia(d, w, h, z.p, 0.025) : null, m = due && v(due) > v(uno) ? due : uno; return { punti: m.p, forza: m.forza };
}

/** Impronta del contenuto del foglio: quanto inchiostro c'è in ogni riquadro di una griglia, tolta la prospettiva. Serve a capire se il foglio è cambiato anche quando sta nello stesso posto. */
const GX = 40, GY = 56;
export function impronta(d, w, h, p) {
  const [a, b, c, e] = p, sx = a.x - b.x + c.x - e.x, sy = a.y - b.y + c.y - e.y, x1 = b.x - c.x, y1 = b.y - c.y, x2 = e.x - c.x, y2 = e.y - c.y, D = x1 * y2 - x2 * y1 || 1, g = (sx * y2 - x2 * sy) / D, k = (x1 * sy - sx * y1) / D;
  const S = 3, m = new Float32Array(GX * GY), out = new Float32Array(GX * GY);
  for (let j = 0; j < GY * S; j++) for (let i = 0; i < GX * S; i++) {
    const u = 0.04 + (0.92 * (i + 0.5)) / (GX * S), v = 0.04 + (0.92 * (j + 0.5)) / (GY * S), z = g * u + k * v + 1;
    const x = Math.max(0, Math.min(w - 1, ((b.x - a.x + g * b.x) * u + (e.x - a.x + k * e.x) * v + a.x) / z | 0)), y = Math.max(0, Math.min(h - 1, ((b.y - a.y + g * b.y) * u + (e.y - a.y + k * e.y) * v + a.y) / z | 0));
    const o = (y * w + x) * 4; m[((j / S) | 0) * GX + ((i / S) | 0)] += (d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) / (256 * S * S);
  }
  // la carta è il più chiaro lì attorno: così ombre e luce diversa non contano
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { let c0 = 1; for (let q = Math.max(0, j - 3); q <= Math.min(GY - 1, j + 3); q++) for (let r = Math.max(0, i - 3); r <= Math.min(GX - 1, i + 3); r++) c0 = Math.max(c0, m[q * GX + r]); out[j * GX + i] = Math.max(0, 1 - m[j * GX + i] / c0 - 0.04); }
  return out;
}
/** 0 = stesso foglio, verso 1 = un'altra pagina. Prova anche piccoli spostamenti, perché i bordi non sono mai identici. */
export function diverso(a, b) {
  const media = (v) => v.reduce((t, x) => t + x, 0) / v.length, ma = media(a), mb = media(b);
  if (ma < 0.012 && mb < 0.012) return 0; // due fogli quasi bianchi
  if (Math.min(ma, mb) < Math.max(ma, mb) * 0.35) return 1;
  let max = -1;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    let n = 0, sa = 0, sb = 0, aa = 0, bb = 0, ab = 0;
    for (let j = 2; j < GY - 2; j++) for (let i = 2; i < GX - 2; i++) { const p = a[j * GX + i], q = b[(j + dy) * GX + i + dx]; n++; sa += p; sb += q; aa += p * p; bb += q * q; ab += p * q; }
    const c = (ab - (sa * sb) / n) / (Math.sqrt((aa - (sa * sa) / n) * (bb - (sb * sb) / n)) || 1); if (c > max) max = c;
  }
  return 1 - max;
}

const bianco = (s) => s.reduce((t, x) => t + x, 0) / s.length < 0.012;
/** Ricorda il foglio appena preso e dice quando davanti ce n'è un altro. Quanto "balla" lo stesso foglio lo misura subito dopo lo scatto. */
export function ricorda(segno) {
  const primi = []; let base = 0.35, altro = 0, via = false;
  return {
    /** Il foglio è uscito o si è spostato di colpo: al ritorno basta poco per considerarlo nuovo. */
    uscito() { via = true; },
    nuovo(s) {
      const d = diverso(segno, s);
      if (!via && primi.length < 4 && d < 0.75) { primi.push(d); base = Math.min(0.5, [...primi].sort((a, b) => a - b)[primi.length >> 1]); return false; }
      altro = d > base + 0.14 ? altro + 1 : 0;
      return altro > 1 || (via && (d > base + 0.06 || (bianco(segno) && bianco(s))));
    },
  };
}

/** Rapporto altezza/larghezza vero del foglio, tolta la prospettiva. Usa la focale tipica della fotocamera del telefono (26 mm). */
export function proporzione(p, w, h) {
  const f = Math.max(w, h) * 0.74, q = p.map((z) => ({ x: (z.x - w / 2) / f, y: (z.y - h / 2) / f })), [a, b, c, d] = q;
  const sx = a.x - b.x + c.x - d.x, sy = a.y - b.y + c.y - d.y, dx1 = b.x - c.x, dy1 = b.y - c.y, dx2 = d.x - c.x, dy2 = d.y - c.y, D = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / D, k = (dx1 * sy - sx * dy1) / D;
  const lati = (dist(p[0], p[3]) + dist(p[1], p[2])) / (dist(p[0], p[1]) + dist(p[3], p[2])); let r = Math.hypot(d.x - a.x + k * d.x, d.y - a.y + k * d.y, k) / Math.hypot(b.x - a.x + g * b.x, b.y - a.y + g * b.y, g);
  if (!Number.isFinite(r) || r / lati > 1.6 || r / lati < 0.62) r = lati;
  for (const A4 of [Math.SQRT2, Math.SQRT1_2]) if (Math.abs(r / A4 - 1) < 0.045) return A4;
  return r;
}

/** Prepara i pixel per la rete: 224x224, media d'area, normalizzazione ImageNet. */
export function perRete(d, w, h) {
  const L = 224, o = new Float32Array(L * L * 3), M = [123.675, 116.28, 103.53], D = [58.395, 57.12, 57.375];
  // al buio la rete si perde: la carta va portata quasi al bianco
  const ist = new Uint32Array(256); let n0 = 0; for (let k = 0; k < d.length; k += 28) { ist[(d[k] * 77 + d[k + 1] * 150 + d[k + 2] * 29) >> 8]++; n0++; } let c0 = 0, alto = 255; while (alto > 1 && (c0 += ist[alto]) < n0 * 0.03) alto--; const G = Math.max(1, Math.min(4, 225 / alto));
  for (let y = 0; y < L; y++) {
    const y0 = Math.floor((y * h) / L), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / L));
    for (let x = 0; x < L; x++) {
      const x0 = Math.floor((x * w) / L), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / L)); let r = 0, g = 0, b = 0, n = 0;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = (j * w + i) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2]; n++; }
      const k = (y * L + x) * 3; o[k] = (Math.min(255, (r / n) * G) - M[0]) / D[0]; o[k + 1] = (Math.min(255, (g / n) * G) - M[1]) / D[1]; o[k + 2] = (Math.min(255, (b / n) * G) - M[2]) / D[2];
    }
  }
  return o;
}
