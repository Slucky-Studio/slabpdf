// Documenti lunghi: allinea pezzi fotografati a tratti e li fonde in un'immagine sola.
// Una trasformazione è una matrice 3x3 per righe: porta i pixel di un pezzo in quelli del riferimento.

export const IDENTITA = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const porta = (H, x, y) => { const z = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z]; };
export const prodotto = (A, B) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]); return o.map((v) => v / o[8]); };
export function inversa(m) {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C;
  return [A / D, (c * h - b * i) / D, (b * f - c * e) / D, B / D, (a * i - c * g) / D, (c * d - a * f) / D, C / D, (b * g - a * h) / D, (a * e - b * d) / D];
}

/** Grigio, punti notevoli e descrittori di un pezzo. */
export function tratti(cv, rgba, w, h) {
  const src = cv.matFromImageData({ data: rgba, width: w, height: h }), g = new cv.Mat(), p = new cv.Mat();
  cv.cvtColor(src, g, cv.COLOR_RGBA2GRAY); src.delete();
  const k = Math.min(1, 1200 / Math.max(w, h)), pw = Math.round(w * k), ph = Math.round(h * k);
  cv.resize(g, p, new cv.Size(pw, ph), 0, 0, cv.INTER_AREA); g.delete();
  const orb = new cv.ORB(3000), kp = new cv.KeyPointVector(), des = new cv.Mat(), no = new cv.Mat();
  orb.detectAndCompute(p, no, kp, des);
  const punti = []; for (let i = 0; i < kp.size(); i++) { const q = kp.get(i).pt; punti.push([q.x / k, q.y / k]); }
  cv.GaussianBlur(p, p, new cv.Size(5, 5), 0);
  const r = { w, h, k, pw, grigio: new Uint8Array(p.data), punti, n: des.rows, des: new Uint8Array(des.data) };
  [p, kp, des, no, orb].forEach((m) => m.delete());
  return r;
}

function coppie(cv, a, b) {
  if (a.n < 8 || b.n < 8) return [];
  const A = cv.matFromArray(a.n, 32, cv.CV_8UC1, a.des), B = cv.matFromArray(b.n, 32, cv.CV_8UC1, b.des), bf = new cv.BFMatcher(cv.NORM_HAMMING, false), m = new cv.DMatchVectorVector(), out = [];
  bf.knnMatch(A, B, m, 3);
  for (let i = 0; i < m.size(); i++) { const v = m.get(i); for (let j = 0; j < v.size(); j++) { const d = v.get(j); if (d.distance < 64) out.push([a.punti[d.queryIdx], b.punti[d.trainIdx], d.queryIdx]); } v.delete(); }
  [A, B, bf, m].forEach((x) => x.delete());
  return out;
}

// Rotazione, scala e spostamento ai minimi quadrati.
function simile(l) {
  let ax = 0, ay = 0, bx = 0, by = 0; for (const [p, q] of l) { ax += p[0]; ay += p[1]; bx += q[0]; by += q[1]; }
  const n = l.length; ax /= n; ay /= n; bx /= n; by /= n; let s = 0, c = 0, d = 0;
  for (const [p, q] of l) { const x = p[0] - ax, y = p[1] - ay, u = q[0] - bx, v = q[1] - by; c += x * u + y * v; s += x * v - y * u; d += x * x + y * y; }
  if (!d) return null; const a = c / d, b = s / d;
  return [a, -b, bx - a * ax + b * ay, b, a, by - b * ax - a * ay, 0, 0, 1];
}

/** Il pezzo nuovo deve stare vicino al riferimento, quasi dritto e della stessa scala, ma non nello stesso posto. */
export function plausibile(H, a, b) {
  const q = [[0, 0], [a.w, 0], [a.w, a.h], [0, a.h]].map(([x, y]) => porta(H, x, y));
  const su = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / a.w, sx = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) / a.h, ang = Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]);
  if (!(su > 0.65 && su < 1.5 && sx > 0.65 && sx < 1.5 && Math.abs(ang) < 0.45)) return null;
  const [cx, cy] = porta(H, a.w / 2, a.h / 2), dx = (cx - b.w / 2) / b.w, dy = (cy - b.h / 2) / b.h;
  if (Math.abs(dx) > 0.95 || Math.abs(dy) > 0.95) return null;
  return { dx, dy };
}

/** Quota dei riquadri con scritte che combaciano dove le due foto si sovrappongono (0..1).
 * La somiglianza d'insieme non basta: in uno scontrino le righe si assomigliano tutte, sono i dettagli a dire se è il punto giusto. */
export function concordanza(H, a, b) {
  const ph = a.grigio.length / a.pw, bh = b.grigio.length / b.pw, L = 28, S = [-3, -1.5, 0, 1.5, 3], P = new Float32Array(196), Q = new Int32Array(392);
  let tanti = 0, si = 0;
  for (let y0 = 0; y0 + L <= ph; y0 += L) for (let x0 = 0; x0 + L <= a.pw; x0 += L) {
    let n = 0, sp = 0, pp = 0, fuori = false;
    for (let y = y0; y < y0 + L && !fuori; y += 2) for (let x = x0; x < x0 + L; x += 2) {
      const [u, v] = porta(H, x / a.k, y / a.k), i = u * b.k, j = v * b.k; if (i < 3 || j < 3 || i > b.pw - 5 || j > bh - 5) { fuori = true; break; }
      const g = a.grigio[y * a.pw + x]; P[n] = g; Q[n * 2] = i; Q[n * 2 + 1] = j; sp += g; pp += g * g; n++;
    }
    if (fuori) continue; const va = pp - (sp * sp) / n; if (va / n < 250) continue; // carta vuota o tavolo: non dice niente
    let top = 0;
    for (const dy of S) for (const dx of S) {
      let sq = 0, qq = 0, pq = 0;
      for (let z = 0; z < n; z++) { const x = Q[z * 2] + dx, y = Q[z * 2 + 1] + dy, i = x | 0, j = y | 0, fx = x - i, fy = y - j, o = j * b.pw + i, g = b.grigio, q = (g[o] * (1 - fx) + g[o + 1] * fx) * (1 - fy) + (g[o + b.pw] * (1 - fx) + g[o + b.pw + 1] * fx) * fy; sq += q; qq += q * q; pq += P[z] * q; }
      const d = Math.sqrt(va * (qq - (sq * sq) / n)), r = d ? (pq - (sp * sq) / n) / d : 0; if (r > top) top = r;
    }
    tanti++; if (top > 0.8) si++;
  }
  return tanti < 6 ? 0 : si / tanti;
}

/** Trova dove va il pezzo `a` rispetto a `b`. `verso`: "giu" | "destra" | "sinistra", solo come preferenza. Null se non combacia; `sicuro` falso = proposta da far controllare a chi scansiona. */
export function allinea(cv, a, b, verso = "giu") {
  const l = coppie(cv, a, b); if (l.length < 12) return null;
  const tol = 4 / a.k;
  const buoni = (H) => { const visti = new Map(); for (const c of l) { const [u, v] = porta(H, c[0][0], c[0][1]), e = Math.hypot(u - c[1][0], v - c[1][1]); if (e < tol && !(visti.get(c[2])?.e <= e)) visti.set(c[2], { e, c }); } return [...visti.values()].map((z) => z.c); };
  const preferito = (s) => (verso === "giu" ? s.dy > 0.08 : verso === "destra" ? s.dx > 0.08 : s.dx < -0.08);
  let seme = 1234567; const caso = () => (seme = (seme * 48271) % 2147483647) % l.length, ipotesi = [];
  for (let t = 0; t < 5000; t++) {
    const p = l[caso()], q = l[caso()]; if (Math.hypot(p[0][0] - q[0][0], p[0][1] - q[0][1]) < 30 / a.k) continue;
    const H = simile([p, q]), s = H && plausibile(H, a, b); if (!s) continue;
    // di ipotesi vicine resta la migliore: servono i punti d'arrivo diversi, non mille copie dello stesso
    const vicina = ipotesi.find((z) => Math.abs(z.dx - s.dx) < 0.012 && Math.abs(z.dy - s.dy) < 0.008), i = buoni(H), v = i.length * (preferito(s) ? 1.1 : 1);
    if (!vicina) ipotesi.push({ H, i, v, ...s }); else if (v > vicina.v) Object.assign(vicina, { H, i, v, ...s });
  }
  const rifinisci = (z) => { let { H, i } = z; for (let g = 0; g < 3; g++) { const n = simile(i); if (!n || !plausibile(n, a, b)) break; const j = buoni(n); if (j.length < i.length) break; H = n; i = j; } return { H, i }; };
  let meglio = null;
  for (const z of ipotesi.filter((z) => z.i.length >= 8).sort((x, y) => y.v - x.v).slice(0, 24)) {
    let { H, i } = rifinisci(z), c = concordanza(H, a, b);
    // telefono inclinato: la prospettiva si usa solo se spiega davvero meglio la sovrapposizione
    const largo = l.filter((k) => { const [u, v] = porta(H, k[0][0], k[0][1]); return Math.hypot(u - k[1][0], v - k[1][1]) < tol * 5; });
    if (largo.length >= 12) {
      const P = cv.matFromArray(largo.length, 1, cv.CV_32FC2, largo.flatMap((k) => k[0])), Q = cv.matFromArray(largo.length, 1, cv.CV_32FC2, largo.flatMap((k) => k[1])), M = cv.findHomography(P, Q, cv.RANSAC, tol);
      if (M.rows === 3) { const m = Array.from(M.data64F); if (plausibile(m, a, b)) { const cm = concordanza(m, a, b), im = buoni(m); if (cm > c + 0.02 || (cm >= c - 0.02 && im.length > i.length * 1.15)) { H = m; c = cm; i = im; } } }
      [P, Q, M].forEach((x) => x.delete());
    }
    const v = c * (preferito(plausibile(H, a, b)) ? 1.04 : 1);
    if (i.length >= 10 && (!meglio || v > meglio.v + 0.02 || (v > meglio.v - 0.02 && i.length > meglio.i.length))) meglio = { H, i, c, v };
    if (meglio && meglio.c > 0.93 && meglio.i.length > 40) break;
  }
  return meglio && meglio.c >= 0.6 ? { H: meglio.H, sicuro: meglio.c >= 0.88, buoni: meglio.i.length, concordanza: meglio.c, ...plausibile(meglio.H, a, b) } : null;
}

/** Misura dell'immagine finale: entro i limiti di una tela su iPhone. */
export function telaUnita(pezzi, massimoArea = 13e6, massimoLato = 12000) {
  const X = [], Y = []; for (const { H, w, h } of pezzi) for (const [x, y] of [[0, 0], [w, 0], [w, h], [0, h]]) { const [u, v] = porta(H, x, y); X.push(u); Y.push(v); }
  const x0 = Math.min(...X), y0 = Math.min(...Y), W = Math.max(...X) - x0, A = Math.max(...Y) - y0, k = Math.min(1, Math.sqrt(massimoArea / (W * A)), massimoLato / Math.max(W, A));
  return { w: Math.round(W * k), h: Math.round(A * k), M: [k, 0, -x0 * k, 0, k, -y0 * k, 0, 0, 1] };
}

/** Tela vuota su cui stendere i pezzi uno alla volta: così in memoria ne resta uno solo. */
export function nuovaTela(w, h) { return { w, h, data: new Uint8ClampedArray(w * h * 4), lontano: new Uint16Array(w * h) }; }

/** Stende un pezzo. Vince il pixel più lontano dal bordo della sua foto, con una sfumatura stretta sulla giuntura. */
export function stendi(t, d, w, h, H) {
  const I = inversa(H), q = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => porta(H, x, y));
  const x0 = Math.max(0, Math.floor(Math.min(...q.map((p) => p[0])))), x1 = Math.min(t.w, Math.ceil(Math.max(...q.map((p) => p[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...q.map((p) => p[1])))), y1 = Math.min(t.h, Math.ceil(Math.max(...q.map((p) => p[1]))));
  const o = t.data, L = t.lontano, F = Math.max(4, Math.min(w, h) * 0.012);
  // stessa luce del già steso, misurata dove si sovrappongono
  let vecchio = 0, nuovo = 0;
  for (let y = y0; y < y1; y += 6) for (let x = x0; x < x1; x += 6) {
    const k = y * t.w + x; if (!L[k]) continue; const z = I[6] * x + I[7] * y + I[8], u = (I[0] * x + I[1] * y + I[2]) / z, v = (I[3] * x + I[4] * y + I[5]) / z; if (u < 0 || v < 0 || u > w - 1 || v > h - 1) continue;
    const j = (Math.round(v) * w + Math.round(u)) * 4; vecchio += o[k * 4] + o[k * 4 + 1] + o[k * 4 + 2]; nuovo += d[j] + d[j + 1] + d[j + 2];
  }
  const luce = vecchio && nuovo ? Math.max(0.8, Math.min(1.25, vecchio / nuovo)) : 1;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const z = I[6] * x + I[7] * y + I[8], u = (I[0] * x + I[1] * y + I[2]) / z, v = (I[3] * x + I[4] * y + I[5]) / z; if (u < 0 || v < 0 || u > w - 1.001 || v > h - 1.001) continue;
    const k = y * t.w + x, dist = 1 + Math.min(u, v, w - 1 - u, h - 1 - v); let a = 1;
    if (L[k]) { a = (dist - L[k] + F) / (2 * F); if (a <= 0) continue; if (a > 1) a = 1; }
    const i = u | 0, j = v | 0, fx = u - i, fy = v - j, p = (j * w + i) * 4, r = p + w * 4;
    for (let c = 0; c < 3; c++) { const val = luce * ((d[p + c] * (1 - fx) + d[p + 4 + c] * fx) * (1 - fy) + (d[r + c] * (1 - fx) + d[r + 4 + c] * fx) * fy); o[k * 4 + c] = o[k * 4 + c] * (1 - a) + val * a; }
    o[k * 4 + 3] = 255; if (dist > L[k]) L[k] = Math.min(65535, dist);
  }
}

/** Le parti che nessuna foto copre diventano bianche. */
export function sbianca(t) { for (let k = 0, j = 0; k < t.lontano.length; k++, j += 4) if (!t.lontano[k]) t.data[j] = t.data[j + 1] = t.data[j + 2] = t.data[j + 3] = 255; }
