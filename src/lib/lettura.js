// Dal risultato dell'OCR a righe in ordine di lettura. Pezzo: { t, c (0..1), x, y, w, h } in frazioni della pagina.
const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const sopra = (a, b) => Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); // quanto si sovrappongono in altezza
/** Raggruppa in righe. Confronta ogni pezzo con il vicino più prossimo, così regge anche le righe un po' storte. */
export function inRighe(pezzi) {
  const righe = [];
  for (const p of [...pezzi].sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2)) {
    let r, meglio = 0.5;
    for (const q of righe) { const v = q.reduce((m, z) => (Math.abs(z.x - p.x) < Math.abs(m.x - p.x) ? z : m)), k = sopra(v, p) / Math.min(v.h, p.h); if (k > meglio) { meglio = k; r = q; } }
    r ? r.push(p) : righe.push([p]);
  }
  for (const r of righe) r.sort((a, b) => a.x - b.x);
  return righe.sort((a, b) => mediana(a.map((p) => p.y + p.h / 2)) - mediana(b.map((p) => p.y + p.h / 2)));
}
/** Cerca il corridoio bianco fra due colonne di testo. Le tabelle non contano: hanno celle strette. */
function corridoio(pezzi, a, b) {
  let meglio = null; const largo = b - a;
  for (let x = a + largo * 0.25; x < b - largo * 0.25; x += 0.004) {
    const s = [], d = [], t = []; for (const p of pezzi) (p.x + p.w <= x + 0.003 ? s : p.x >= x - 0.003 ? d : t).push(p);
    if (s.length < 4 || d.length < 4 || t.length > Math.min(s.length, d.length) * 0.5) continue;
    if (mediana(s.map((p) => p.w)) < largo * 0.22 || mediana(d.map((p) => p.w)) < largo * 0.22) continue;
    if (!meglio || t.length < meglio.t.length) meglio = { x, s, d, t };
  }
  return meglio;
}
/** Righe in ordine di lettura: prima tutta la colonna di sinistra, poi quella di destra. */
export function ordina(pezzi, a = 0, b = 1) {
  const c = pezzi.length > 7 && corridoio(pezzi, a, b); if (!c) return inRighe(pezzi);
  const fasce = c.t.sort((p, q) => p.y - q.y), out = []; let da = -1; // i titoli a tutta larghezza separano le fasce
  const fascia = (su, giu) => { const in_ = (l) => l.filter((p) => { const m = p.y + p.h / 2; return m > su && m <= giu; }); out.push(...ordina(in_(c.s), a, c.x), ...ordina(in_(c.d), c.x, b)); };
  for (const t of fasce) { const m = t.y + t.h / 2; fascia(da, m); out.push([t]); da = m; }
  fascia(da, 9); return out;
}
/** Parole vicine diventano un pezzo solo. Le parole restano in `p`, con la loro posizione. */
export function daParole(parole, forma) {
  const out = [];
  for (const r of inRighe(parole)) { let q; for (const p of r) { if (q && p.x - (q.x + q.w) < Math.max(q.h, p.h) * forma * 1.3) { const y = Math.min(q.y, p.y), giu = Math.max(q.y + q.h, p.y + p.h); q.t += " " + p.t; q.p.push(p); q.w = p.x + p.w - q.x; q.y = y; q.h = giu - y; } else out.push((q = { ...p, p: [p] })); } }
  for (const q of out) q.c = q.p.reduce((s, p) => s + p.c * p.t.length, 0) / q.p.reduce((s, p) => s + p.t.length, 0);
  return out;
}
/** Parole di Tesseract (`blocks`) nel nostro formato. */
export const daTess = (data, W, H) => (data.blocks || []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines).flatMap((l) => l.words).map(({ text, confidence, bbox: b }) => ({ t: text, c: confidence / 100, x: b.x0 / W, y: b.y0 / H, w: (b.x1 - b.x0) / W, h: (b.y1 - b.y0) / H }));
/** Unisce le due letture: valgono le parole di Tesseract; dove manca o è incerto resta quello che ha visto Paddle. `forma` = altezza / larghezza. */
export function fondi(paddle, tess, forma) {
  const buone = tess.filter((p) => p.t.trim() && p.w > 0 && p.h > 0 && p.h < 0.2), usate = new Set(), out = [];
  for (const r of paddle) {
    const m = r.h * 0.12, dentro = buone.filter((p) => { const cx = p.x + p.w / 2, cy = p.y + p.h / 2; return cx > r.x && cx < r.x + r.w && cy > r.y + m && cy < r.y + r.h - m; });
    const lun = (l) => l.reduce((s, p) => s + p.t.length, 0), n = lun(dentro), att = r.t.replace(/\s/g, "").length, c = n ? dentro.reduce((s, p) => s + p.c * p.t.length, 0) / n : 0;
    if (c >= 0.6 && (n >= att * 0.75 || r.c + 0.1 < c)) dentro.forEach((p) => usate.add(p)); // presa più sotto, parola per parola
    else { out.push(r); dentro.forEach((p) => usate.add(p) && (p.via = 1)); }
  }
  const resto = buone.filter((p) => !p.via && (usate.has(p) || p.c >= 0.6)); buone.forEach((p) => delete p.via);
  return [...out, ...daParole(resto, forma)];
}
export const testoRighe = (righe) => {
  const alt = mediana(righe.map((r) => mediana(r.map((p) => p.h)))); let s = "", su;
  for (const r of righe) { const y = mediana(r.map((p) => p.y)); if (su !== undefined) s += y - su > alt * 2.6 ? "\n\n" : "\n"; s += r.map((p) => p.t).join(" "); su = y; }
  return s;
};
/** Via la spazzatura di trame e disegni: pezzi corti e incerti; se poi non resta nessuna parola credibile, la pagina non ha testo. */
export function senzaScarti(pezzi) {
  const n = (p) => (p.t.match(/[\p{L}\p{N}]/gu) || []).length;
  const buoni = pezzi.filter((p) => (n(p) > 2 ? p.c >= 0.5 : n(p) ? p.c >= 0.75 : p.c >= 0.9));
  return buoni.some((p) => n(p) >= 3 && p.c >= 0.7) ? buoni : [];
}
/** Il modello leggero salta spesso lo spazio dopo la punteggiatura: si rimette solo dove non c'è dubbio (non in ore, numeri, indirizzi). */
export const spazi = (t) => (/:\/\/|www\.|@/.test(t) ? t : t.replace(/(\p{Ll}{3}[:;,])(?=[\p{L}\d€])/gu, "$1 ").replace(/(^|\s)([Nn]\.)(?=\d)/g, "$1$2 "));
/** Per cercare: minuscole, senza accenti, apostrofi tutti uguali. Restituisce anche da dove viene ogni carattere. */
export function piatto(t) {
  let s = ""; const da = []; let i = 0;
  for (const c of t) { const k = /\s/.test(c) ? " " : c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘`´]/g, "'").replace(/[“”«»]/g, '"').toLowerCase(); if (!(k === " " && s.endsWith(" "))) for (const z of k) { s += z; da.push(i); } i += c.length; }
  return { s, da };
}
