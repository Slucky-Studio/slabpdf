// Motore immagini di SlabPDF: bordi, prospettiva, bianco e nero ad alto contrasto.
// Riceve `cv` (OpenCV.js) dall'esterno: funziona sia nel worker sia nei test.

const ordina = (p) => {
  const s = [...p].sort((a, b) => a.x + a.y - (b.x + b.y));
  const d = [...p].sort((a, b) => a.y - a.x - (b.y - b.x));
  return [s[0], d[0], s[3], d[3]]; // alto-sx, alto-dx, basso-dx, basso-sx
};
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Cerca il foglio. Restituisce 4 punti in coordinate dell'immagine ricevuta, oppure null. */
export function trovaFoglio(cv, rgba, w, h, lato = 480) {
  const usati = [];
  const M = (...a) => { const m = new cv.Mat(...a); usati.push(m); return m; };
  try {
    const src = cv.matFromImageData({ data: rgba, width: w, height: h }); usati.push(src);
    const k = Math.min(1, lato / Math.max(w, h));
    const piccola = M(), grigia = M(), mask = M();
    cv.resize(src, piccola, new cv.Size(Math.round(w * k), Math.round(h * k)), 0, 0, cv.INTER_AREA);
    cv.cvtColor(piccola, grigia, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(grigia, grigia, new cv.Size(5, 5), 0);
    const W = grigia.cols, H = grigia.rows, area = W * H;
    const ker = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)); usati.push(ker);
    let migliore = null;
    const valuta = () => {
      const cs = new cv.MatVector(), ger = new cv.Mat();
      cv.findContours(mask, cs, ger, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
      for (let i = 0; i < cs.size(); i++) {
        const c = cs.get(i), hull = new cv.Mat(), q = new cv.Mat();
        cv.convexHull(c, hull);
        const a = cv.contourArea(hull);
        if (a > area * 0.12 && a < area * 0.985) {
          const per = cv.arcLength(hull, true);
          for (const e of [0.02, 0.035, 0.05]) {
            cv.approxPolyDP(hull, q, e * per, true);
            if (q.rows !== 4) continue;
            const p = ordina([0, 1, 2, 3].map((j) => ({ x: q.data32S[j * 2], y: q.data32S[j * 2 + 1] })));
            if (new Set(p).size < 4) break;
            let peggiore = 0; // scostamento dell'angolo da 90 gradi
            for (let j = 0; j < 4; j++) {
              const A = p[(j + 3) % 4], B = p[j], C = p[(j + 1) % 4];
              const cos = ((A.x - B.x) * (C.x - B.x) + (A.y - B.y) * (C.y - B.y)) / (dist(A, B) * dist(C, B) || 1);
              peggiore = Math.max(peggiore, Math.abs(cos));
            }
            if (peggiore > 0.5) break;
            const riemp = Math.min(1, a / (cv.contourArea(q) || 1));
            const punti = (a / area) * (1 - peggiore) * riemp;
            if (!migliore || punti > migliore.punti) migliore = { punti, p };
            break;
          }
        }
        c.delete(); hull.delete(); q.delete();
      }
      cs.delete(); ger.delete();
    };
    // 1) contorni  2) foglio chiaro su fondo scuro (Otsu)
    const ist = new Uint32Array(256); let somma = 0, mediana = 0;
    for (const v of grigia.data) ist[v]++;
    while (somma < area / 2) somma += ist[mediana++];
    for (const f of [0.66, 0.33]) {
      cv.Canny(grigia, mask, Math.max(10, f * mediana * 0.5), Math.max(30, Math.min(255, f * mediana * 1.5)));
      cv.dilate(mask, mask, ker);
      valuta();
    }
    cv.threshold(grigia, mask, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    valuta();
    return migliore && migliore.p.map((q) => ({ x: Math.min(w, (q.x + 0.5) / k), y: Math.min(h, (q.y + 0.5) / k) }));
  } finally { usati.forEach((m) => m.delete()); }
}

/** Raddrizza il foglio. `massimo` limita il lato lungo per non esaurire la memoria. */
export function raddrizza(cv, rgba, w, h, punti, massimo = 3508) {
  // stringe di un soffio verso il centro per non lasciare il filo scuro del tavolo
  const mx = punti.reduce((t, p) => t + p.x / 4, 0), my = punti.reduce((t, p) => t + p.y / 4, 0);
  punti = punti.map((p) => ({ x: p.x + (mx - p.x) * 0.008, y: p.y + (my - p.y) * 0.008 }));
  const [a, b, c, d] = punti;
  let lw = Math.max(dist(a, b), dist(d, c)), lh = Math.max(dist(a, d), dist(b, c));
  const k = Math.min(1, massimo / Math.max(lw, lh));
  lw = Math.max(8, Math.round(lw * k)); lh = Math.max(8, Math.round(lh * k));
  const src = cv.matFromImageData({ data: rgba, width: w, height: h });
  const da = cv.matFromArray(4, 1, cv.CV_32FC2, punti.flatMap((p) => [p.x, p.y]));
  const aM = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, lw, 0, lw, lh, 0, lh]);
  const M = cv.getPerspectiveTransform(da, aM), out = new cv.Mat();
  cv.warpPerspective(src, out, M, new cv.Size(lw, lh), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
  const data = new Uint8ClampedArray(out.data);
  [src, da, aM, M, out].forEach((m) => m.delete());
  return { data, width: lw, height: lh };
}

/** Toglie ombre e grigiore dividendo per lo sfondo stimato. Restituisce un canale di grigi. */
export function pulisciSfondo(cv, rgba, w, h) {
  const src = cv.matFromImageData({ data: rgba, width: w, height: h });
  const g = new cv.Mat(); cv.cvtColor(src, g, cv.COLOR_RGBA2GRAY); src.delete();
  const k = Math.min(1, 420 / Math.max(w, h));
  const p = new cv.Mat(), sfondo = new cv.Mat();
  cv.resize(g, p, new cv.Size(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), 0, 0, cv.INTER_AREA);
  const lato = 2 * Math.round(Math.max(p.cols, p.rows) / 45) + 1;
  const ker = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(lato, lato));
  cv.morphologyEx(p, p, cv.MORPH_CLOSE, ker); // cancella il testo, resta la carta con le ombre
  cv.medianBlur(p, p, Math.min(31, lato | 1));
  cv.GaussianBlur(p, p, new cv.Size(0, 0), lato / 3);
  cv.resize(p, sfondo, new cv.Size(w, h), 0, 0, cv.INTER_LINEAR);
  const out = new cv.Mat();
  cv.divide(g, sfondo, out, 255);
  const r = new Uint8Array(out.data);
  [g, p, sfondo, ker, out].forEach((m) => m.delete());
  return r;
}

/**
 * Bianco e nero ad alto contrasto: sfondo normalizzato + soglia locale di Sauvola con bordi morbidi
 * + pulizia dei puntini isolati. `forza` 0..100 (50 = consigliato).
 */
export function altoContrasto(cv, rgba, w, h, forza = 50) {
  const g0 = pulisciSfondo(cv, rgba, w, h);
  const m = cv.matFromArray(h, w, cv.CV_8UC1, g0);
  // toglie la grana, poi recupera la nitidezza persa: tiene aperte le lettere piccole
  const lisc = new cv.Mat(), largo = new cv.Mat();
  cv.GaussianBlur(m, lisc, new cv.Size(0, 0), 1.1);
  cv.GaussianBlur(m, largo, new cv.Size(0, 0), 3.2);
  cv.addWeighted(lisc, 2.3, largo, -1.3, 0, m);
  const g = new Uint8Array(m.data); [m, lisc, largo].forEach((x) => x.delete());
  const raggio = Math.max(8, Math.round(Math.max(w, h) / 110));
  const K = 0.44 - 0.0036 * forza;        // meno K = tratti più neri e pieni
  const morbido = 74 - 0.5 * forza;      // più forza = bordi più netti
  const piede = 172 + 0.24 * forza;       // sfondo = 255: sotto questa soglia è inchiostro anche se è un puntino isolato
  const colS = new Uint32Array(w), colQ = new Uint32Array(w);
  const riga = (y, s) => { const o = y * w; for (let x = 0; x < w; x++) { const v = g[o + x]; colS[x] += s * v; colQ[x] += s * v * v; } };
  const out = new Uint8Array(w * h);
  for (let y = 0; y < Math.min(raggio, h); y++) riga(y, 1);
  for (let y = 0; y < h; y++) {
    if (y + raggio < h) riga(y + raggio, 1);
    if (y - raggio - 1 >= 0) riga(y - raggio - 1, -1);
    const righe = Math.min(h - 1, y + raggio) - Math.max(0, y - raggio) + 1;
    let S = 0, Q = 0;
    for (let x = 0; x < Math.min(raggio, w); x++) { S += colS[x]; Q += colQ[x]; }
    const o = y * w;
    for (let x = 0; x < w; x++) {
      if (x + raggio < w) { S += colS[x + raggio]; Q += colQ[x + raggio]; }
      if (x - raggio - 1 >= 0) { S -= colS[x - raggio - 1]; Q -= colQ[x - raggio - 1]; }
      const n = righe * (Math.min(w - 1, x + raggio) - Math.max(0, x - raggio) + 1);
      const media = S / n, dev = Math.sqrt(Math.max(0, Q / n - media * media));
      const T = Math.max(media * (1 + K * (dev / 128 - 1)), piede);
      const v = ((g[o + x] - T) / morbido + 0.5) * 255;
      out[o + x] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  // puntini isolati: si tolgono solo lontano dal testo, così restano punti, virgole e accenti
  const bin = cv.matFromArray(h, w, cv.CV_8UC1, out), et = new cv.Mat(), st = new cv.Mat(), ce = new cv.Mat();
  cv.threshold(bin, bin, 150, 255, cv.THRESH_BINARY_INV);
  const n = cv.connectedComponentsWithStats(bin, et, st, ce, 8, cv.CV_32S);
  const mpx = (w * h) / 1e6, grande = mpx * 5, minimo = Math.max(3, mpx * (0.5 + forza / 60));
  const cella = 2 * raggio, gw = Math.ceil(w / cella), gh = Math.ceil(h / cella), testo = new Uint8Array(gw * gh);
  const S5 = st.data32S, via = new Uint8Array(n);
  for (let i = 1; i < n; i++) {
    if (S5[i * 5 + 4] < grande) continue;
    const x0 = S5[i * 5], y0 = S5[i * 5 + 1], x1 = x0 + S5[i * 5 + 2], y1 = y0 + S5[i * 5 + 3];
    if (x1 - x0 > w * 0.6 || y1 - y0 > h * 0.6) continue; // bordi e righe lunghe non contano come testo
    for (let cy = Math.max(0, ((y0 / cella) | 0) - 1); cy <= Math.min(gh - 1, ((y1 / cella) | 0) + 1); cy++)
      for (let cx = Math.max(0, ((x0 / cella) | 0) - 1); cx <= Math.min(gw - 1, ((x1 / cella) | 0) + 1); cx++) testo[cy * gw + cx] = 1;
  }
  for (let i = 1; i < n; i++) {
    const ar = S5[i * 5 + 4]; if (ar >= grande) continue;
    const cx = ((S5[i * 5] + S5[i * 5 + 2] / 2) / cella) | 0, cy = ((S5[i * 5 + 1] + S5[i * 5 + 3] / 2) / cella) | 0;
    if (!testo[Math.min(gh - 1, cy) * gw + Math.min(gw - 1, cx)] || ar < minimo) via[i] = 1;
  }
  const E = et.data32S;
  for (let i = 0; i < out.length; i++) if (via[E[i]] || (E[i] === 0 && out[i] > 215)) out[i] = 255;
  [bin, et, st, ce].forEach((x) => x.delete());
  return out;
}

export function grigioInRgba(g) {
  const r = new Uint8ClampedArray(g.length * 4);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) { r[j] = r[j + 1] = r[j + 2] = g[i]; r[j + 3] = 255; }
  return r;
}

/** Aspetta che OpenCV.js sia pronto. L'oggetto ha un proprio `then` che manderebbe `await` in ciclo: va tolto. */
export function cvPronto(cv) {
  return new Promise((ok) => {
    const fine = () => { delete cv.then; cv.then = undefined; ok(); };
    if (cv.Mat) fine(); else cv.onRuntimeInitialized = fine;
  });
}

/** I sei filtri. Restituisce RGBA. */
export function filtra(cv, rgba, w, h, nome, forza = 50) {
  if (nome === "orig") return rgba;
  if (nome === "contrasto" || nome === "stampa") return grigioInRgba(altoContrasto(cv, rgba, w, h, nome === "stampa" ? 90 : forza));
  if (nome === "grigi" || nome === "bn") {
    const g = pulisciSfondo(cv, rgba, w, h), [a, b] = nome === "bn" ? [1.9, -190] : [1.12, -22]; // bn: contrasto deciso ma con i mezzi toni
    const t = Uint8ClampedArray.from({ length: 256 }, (_, i) => i * a + b); for (let i = 0; i < g.length; i++) g[i] = t[g[i]];
    return grigioInRgba(g);
  }
  // colore: ogni canale diviso per la luce della carta (toglie ombre e dominante, tiene i colori)
  const src = cv.matFromImageData({ data: rgba, width: w, height: h }), can = new cv.MatVector(), k = Math.min(1, 420 / Math.max(w, h)), out = new Uint8ClampedArray(w * h * 4);
  cv.split(src, can); src.delete(); const t = Uint8ClampedArray.from({ length: 256 }, (_, i) => i * 1.1 - 20);
  for (let c = 0; c < 3; c++) {
    const g = can.get(c), p = new cv.Mat(), s = new cv.Mat(), o = new cv.Mat();
    cv.resize(g, p, new cv.Size(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), 0, 0, cv.INTER_AREA);
    const l = 2 * Math.round(Math.max(p.cols, p.rows) / 45) + 1, ker = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(l, l));
    cv.morphologyEx(p, p, cv.MORPH_CLOSE, ker); cv.GaussianBlur(p, p, new cv.Size(0, 0), l / 2); cv.resize(p, s, new cv.Size(w, h), 0, 0, cv.INTER_LINEAR); cv.divide(g, s, o, 255);
    const d = o.data; for (let i = 0, j = c; i < d.length; i++, j += 4) out[j] = t[d[i]];
    [g, p, s, o, ker].forEach((m) => m.delete());
  }
  can.delete(); for (let j = 3; j < out.length; j += 4) out[j] = 255; return out;
}
