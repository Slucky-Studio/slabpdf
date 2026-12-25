// Lo scontrino nei documenti lunghi: la carta è la zona chiara e senza colore più grande.

/** Quattro angoli (pixel dell'immagine ricevuta) o null. I pixel nero pieno sono il vuoto fra le foto e non contano. */
export function cartaChiara(cv, rgba, w, h, lato = 900) {
  const k = Math.min(1, lato / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k), usati = [], M = (m) => (usati.push(m), m);
  try {
    const src = M(cv.matFromImageData({ data: rgba, width: w, height: h })), p = M(new cv.Mat());
    cv.resize(src, p, new cv.Size(W, H), 0, 0, cv.INTER_AREA);
    const n = W * H, d = p.data, chiaro = new Uint8Array(n), conta = new Float64Array(256); let coperti = 0;
    for (let i = 0, j = 0; i < n; i++, j += 4) { const v = Math.min(d[j], d[j + 1], d[j + 2]); chiaro[i] = v; if (d[j] | d[j + 1] | d[j + 2]) { conta[v]++; coperti++; } }
    // soglia di Otsu sulle sole parti fotografate
    let tot = 0; for (let v = 0; v < 256; v++) tot += v * conta[v];
    let na = 0, sa = 0, meglio = 0, soglia = 0, stacco = 0;
    for (let v = 0; v < 256; v++) { na += conta[v]; sa += v * conta[v]; const nb = coperti - na; if (!na || !nb) continue; const diff = (tot - sa) / nb - sa / na, q = na * nb * diff * diff; if (q > meglio) { meglio = q; soglia = (sa / na + (tot - sa) / nb) / 2; stacco = diff; } } // soglia a metà fra le due medie: il rumore del piano resta sotto
    if (stacco < 30) return null; // carta e piano troppo simili
    const bin = M(new cv.Mat(H, W, cv.CV_8UC1)); for (let i = 0; i < n; i++) bin.data[i] = chiaro[i] > soglia ? 255 : 0;
    const l = 2 * Math.round(Math.min(W, H) / 120) + 1, ker = M(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(l, l)));
    cv.morphologyEx(bin, bin, cv.MORPH_CLOSE, ker); cv.morphologyEx(bin, bin, cv.MORPH_OPEN, ker); // prima chiudi: fra righe fitte la carta è sottile
    const cs = M(new cv.MatVector()), ger = M(new cv.Mat()); cv.findContours(bin, cs, ger, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    let top = null, area = 0; for (let i = 0; i < cs.size(); i++) { const c = M(cs.get(i)), a = cv.contourArea(c); if (a > area) { area = a; top = c; } }
    if (!top || area < coperti * 0.08 || area > n * 0.97) return null;
    const guscio = M(new cv.Mat()); cv.convexHull(top, guscio);
    const v = guscio.data32S, q = [null, null, null, null], voto = [(x, y) => -x - y, (x, y) => x - y, (x, y) => x + y, (x, y) => y - x], best = [-1e9, -1e9, -1e9, -1e9];
    for (let i = 0; i < v.length; i += 2) voto.forEach((f, a) => { const s = f(v[i], v[i + 1]); if (s > best[a]) { best[a] = s; q[a] = { x: v[i], y: v[i + 1] }; } });
    let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += a.x * b.y - b.x * a.y; }
    if (area < (Math.abs(s) / 2) * 0.82) return null; // non è un rettangolo
    return q.map((z) => ({ x: z.x / k, y: z.y / k }));
  } finally { usati.forEach((m) => m.delete()); }
}
