// Pagine lunghe: il limite non è il lato lungo ma i pixel totali, altrimenti uno scontrino diventa largo pochi pixel.
export const lunga = (w, h) => Math.max(w, h) / Math.min(w, h) > 1.7;
export const scala = (w, h, lato = 3508) => (lunga(w, h) ? Math.min(1, lato / Math.sqrt(w * h / 1.05), (lato * 3.4) / Math.max(w, h)) : Math.min(1, lato / Math.max(w, h)));
/** Lato lungo che avrebbe un foglio A4 con gli stessi pixel: da qui si prendono raggi e soglie dei filtri. */
export const misura = (w, h) => (lunga(w, h) ? Math.sqrt(w * h) * 1.19 : Math.max(w, h));

/** Dove tagliare una pagina lunga in fogli A4: per ogni taglio la riga con meno inchiostro nell'ultimo sesto del foglio. */
export function tagliA4(rgba, w, h) {
  const foglio = Math.round(w * Math.SQRT2), out = [0];
  while (h - out[out.length - 1] > foglio * 1.02) {
    const da = out[out.length - 1]; let meglio = da + foglio, poco = Infinity;
    for (let y = da + foglio; y > da + foglio * 0.83; y--) {
      let n = 0; for (let x = 0; x < w; x += 2) if (rgba[(y * w + x) * 4 + 1] < 160) n++;
      if (n < poco) { poco = n; meglio = y; if (!n) { let z = y; while (z > da + foglio * 0.83 && y - z < 12) { let m = 0; for (let x = 0; x < w; x += 2) if (rgba[(z * w + x) * 4 + 1] < 160) { m = 1; break; } if (m) break; z--; } meglio = (y + z) >> 1; break; } }
    }
    out.push(meglio);
  }
  out.push(h); return out;
}
