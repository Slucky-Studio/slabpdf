/** Errori OCR: distanza di Levenshtein fra testo atteso e letto, contando anche gli spazi sbagliati. */
export function errori(atteso, letto) {
  const n = (s) => s.normalize("NFC").replace(/[’‘`]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
  const a = n(atteso), b = n(letto); let p = Uint16Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const q = new Uint16Array(b.length + 1); q[0] = i; for (let j = 1; j <= b.length; j++) q[j] = Math.min(q[j - 1] + 1, p[j] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; }
  return { distanza: p[b.length], cer: p[b.length] / Math.max(1, a.length) };
}
