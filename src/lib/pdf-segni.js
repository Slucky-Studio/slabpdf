// Annotazioni e oscuramento. Riceve `mupdf` da fuori: funziona nel worker e nei test.
// Tutte le misure sono nei punti della pagina come la si vede (anche ruotata), origine in alto a sinistra.
import { piatto } from "./lettura.js"; import { disegnaTesto, righe } from "./caratteri.js"; import { giro, versoPagina, scritteSopra } from "./pdf-strumenti.js"; import { CF, PERSONALI, trovaPersonali } from "./dati-personali.js";

const TIPI = { Highlight: "evid", Underline: "sott", StrikeOut: "barra", Ink: "disegno", FreeText: "testo", Text: "nota" };
const NOMI = Object.fromEntries(Object.entries(TIPI).map(([k, v]) => [v, k]));
const r1 = (v) => Math.round(v * 10) / 10;
const rgb = (c, se) => (c?.length === 3 ? c : c?.length === 1 ? [c[0], c[0], c[0]] : se);
const ingombro = (quads) => { const x = quads.filter((_, i) => !(i % 2)), y = quads.filter((_, i) => i % 2); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };

/* ---- annotazioni ---- */
// Il nome di un'annotazione si ricava da com'è fatta: resta valido anche se il file nel frattempo è stato riscritto.
const chiave = (a) => `${a.getType()}|${a.getBounds().map(Math.round)}|${a.getContents()}`;
function leggi(a) {
  const t = TIPI[a.getType()], o = { t, k: chiave(a) };
  if (t === "disegno") return { ...o, c: rgb(a.getColor(), [0, 0, 0]), s: a.getBorderWidth() || 1, l: a.getInkList().map((s) => s.map(([x, y]) => [r1(x), r1(y)])) };
  if (t === "testo") { const d = a.getDefaultAppearance(); return { ...o, c: rgb(d.color, [0, 0, 0]), corpo: d.size || 12, r: a.getRect().map(r1), txt: a.getContents(), ...stile(a) }; }
  if (t === "nota") return { ...o, c: rgb(a.getColor(), [1, 0.8, 0]), r: a.getRect().map(r1), txt: a.getContents() };
  return { ...o, c: rgb(a.getColor(), [1, 0.85, 0]), q: a.getQuadPoints().map((z) => ingombro(z).map(r1)) };
}
/** Carattere e formato, scritti da noi accanto all'annotazione. Se un'altra app ha cambiato il testo non valgono più. */
function stile(a) {
  try {
    const s = a.getObject().get("OmniPDF"); if (s.isNull()) return {}; const { t, n, ...o } = JSON.parse(s.asString());
    return righe(t).join("\n") === righe(a.getContents()).join("\n") ? { ...o, ...(n && { g: n }) } : {};
  } catch { return {}; }
}
const nostre = (p) => p.getAnnotations().filter((a) => TIPI[a.getType()]);
export const leggiSegni = (p) => nostre(p).map(leggi);
export function togliSegni(p) { for (const a of nostre(p)) p.deleteAnnotation(a); }
function crea(p, o, con) {
  const a = p.createAnnotation(NOMI[o.t]);
  if (o.t === "disegno") { a.setInkList(o.l); a.setColor(o.c); a.setBorderWidth(o.s); }
  else if (o.t === "testo") { a.setRect(o.r); a.setDefaultAppearance("Helv", o.corpo, o.c); a.setBorderWidth(0); a.setContents(o.txt); }
  else if (o.t === "nota") { a.setRect(o.r); a.setColor(o.c); a.setContents(o.txt); }
  else { a.setQuadPoints(o.q.map(([x0, y0, x1, y1]) => [x0, y0, x1, y0, x0, y1, x1, y1])); a.setColor(o.c); }
  a.update();
  if (o.t === "testo" && con) { // l'aspetto lo disegniamo noi: così carattere, stile e allineamento si vedono uguali in ogni app
    const { mupdf, d, file } = con, ob = a.getObject(); disegnaTesto(mupdf, d, ob.get("AP").get("N"), o, file, versoPagina([0, 0, 1, 1], giro(p.getObject()))); ob.delete("CL");
    const { f = "Arial", b, i, u, a: al = "s", g } = o; ob.put("OmniPDF", d.newString(JSON.stringify({ f, b, i, u, a: al, t: o.txt, n: g }))); ob.put("Q", { s: 0, c: 1, d: 2 }[al]);
  }
}
/** `con`: { mupdf, d, file } per disegnare i testi col loro carattere. */
export function mettiSegni(p, lista, con) { for (const o of lista) crea(p, o, con); }
/** Porta le annotazioni da una pagina alla sua copia in un altro documento `n`, con l'aspetto dei testi così com'è. */
export function portaSegni(da, a, n) {
  const l = leggiSegni(da); if (!l.length) return; mettiSegni(a, l);
  const testi = (p) => nostre(p).filter((x) => x.getType() === "FreeText").map((x) => x.getObject()), nuovi = testi(a);
  testi(da).forEach((o, i) => {
    const s = o.get("AP").get("N"), t = nuovi[i]?.get("AP").get("N"); if (o.get("OmniPDF").isNull() || !s.isStream() || !t?.isStream()) return;
    for (const k of ["BBox", "Matrix", "Resources"]) if (!s.get(k).isNull()) t.put(k, n.graftObject(s.get(k)));
    t.writeStream(s.readStream()); nuovi[i].put("OmniPDF", n.newString(o.get("OmniPDF").asString())); nuovi[i].delete("CL");
  });
}
/** `cambi`: { pagina: { togli: [chiavi], metti: [segni] } }. Il resto del documento non si tocca. */
export function applicaSegni(d, cambi, con) {
  for (const [i, { togli = [], metti = [] }] of Object.entries(cambi)) {
    const p = d.loadPage(+i), via = [...togli];
    for (const a of nostre(p)) { const j = via.indexOf(chiave(a)); if (j >= 0) { via.splice(j, 1); p.deleteAnnotation(a); } }
    mettiSegni(p, metti, con && { ...con, d });
  }
  return { by: d.saveToBuffer("garbage=3,compress").asUint8Array().slice(), pagine: d.countPages() };
}

/* ---- parole di una pagina ---- */
/** [x0, y0, x1, y1, riga, parola], nell'ordine di lettura. */
export function parole(p) {
  const out = []; let riga = 0, w = null; const st = p.toStructuredText("preserve-whitespace");
  const chiudi = () => { if (w) out.push(w); w = null; };
  st.walk({
    onChar(t, o, f, g, q) {
      if (!t.trim()) return chiudi();
      const x0 = Math.min(q[0], q[4]), x1 = Math.max(q[2], q[6]); let y0 = Math.min(q[1], q[3]), y1 = Math.max(q[5], q[7]);
      // il testo riconosciuto (carattere invisibile) ha riquadri un po' bassi rispetto alle lettere della foto
      if (/SlabVuoto/.test(f.getName())) { const h = y1 - y0; y0 -= h * 0.18; y1 += h * 0.04; }
      if (!w) w = [x0, y0, x1, y1, riga, t]; else { w[0] = Math.min(w[0], x0); w[1] = Math.min(w[1], y0); w[2] = Math.max(w[2], x1); w[3] = Math.max(w[3], y1); w[5] += t; }
    },
    endLine() { chiudi(); riga++; },
  });
  st.destroy(); return out;
}
/** Parole della pagina più quelle scritte sopra (note, testi, moduli): un dato lì dentro si copre insieme a tutta la scritta. */
export function paroleTutte(p) {
  const l = parole(p); let riga = (l.at(-1)?.[4] ?? 0) + 2;
  for (const { t, r } of scritteSopra(p)) for (const x of t.split("\n")) { for (const w of x.split(/\s+/)) if (w) l.push([...r, riga, w]); riga++; }
  return l;
}
/** Un riquadro per riga attorno alle parole date. */
function perRiga(l) {
  const r = [];
  for (const w of l) { const u = r[r.length - 1]; if (u && u.riga === w[4]) { u.q[0] = Math.min(u.q[0], w[0]); u.q[1] = Math.min(u.q[1], w[1]); u.q[2] = Math.max(u.q[2], w[2]); u.q[3] = Math.max(u.q[3], w[3]); } else r.push({ riga: w[4], q: [w[0], w[1], w[2], w[3]] }); }
  return r.map((z) => z.q.map(r1));
}
const vicina = (l, [x, y], tol) => { let m = -1, dm = tol; l.forEach((w, i) => { const d = Math.hypot(Math.max(w[0] - x, 0, x - w[2]), Math.max(w[1] - y, 0, y - w[3])); if (d < dm || (d === 0 && m < 0)) { m = i; dm = d; } }); return m; };
/** Come selezionare del testo col dito: dalla parola sotto il punto di partenza a quella sotto il dito. [] se lì non c'è testo. */
export function seleziona(l, da, a, tol = 9) {
  const i = vicina(l, da, tol); let j = vicina(l, a, tol);
  // finito il dito oltre la fine (o prima dell'inizio) di una riga: vale la parola più vicina di quella riga
  if (i >= 0 && j < 0) { let m = Infinity; l.forEach((w, k) => { const dy = Math.max(w[1] - a[1], 0, a[1] - w[3]), dx = Math.max(w[0] - a[0], 0, a[0] - w[2]); if (dy <= tol && dy * 1000 + dx < m) { m = dy * 1000 + dx; j = k; } }); }
  if (i >= 0 && j >= 0) return perRiga(l.slice(Math.min(i, j), Math.max(i, j) + 1));
  const [x0, x1] = [Math.min(da[0], a[0]), Math.max(da[0], a[0])], [y0, y1] = [Math.min(da[1], a[1]), Math.max(da[1], a[1])];
  return perRiga(l.filter((w) => w[0] < x1 && w[2] > x0 && w[1] < y1 && w[3] > y0));
}

/* ---- ricerca di cosa oscurare ---- */
const N = "[0-9O]";
export const DATI = {
  "Codice fiscale": CF,
  IBAN: new RegExp(`(?<![A-Z0-9])(?:IT ?${N}{2} ?[A-Z](?: ?${N}){10}(?: ?[A-Z0-9]){12}|[A-Z]{2}\\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?)`, "gi"),
  Telefono: /(?<![A-Z0-9,])(?:(?:\+|00) ?39[ .\-/]?)?(?:3\d{2}|0\d{1,3})(?:[ .\-/]?\d){5,8}(?![A-Z0-9]|,\d)/gi,
  Email: /[\w.+-]+ ?@ ?[\w-]+(?:\.[\w-]+)+/g,
};
const mod97 = (s) => { let r = 0; for (const c of s.slice(4) + s.slice(0, 4)) { const v = parseInt(c, 36); r = (r * (v > 9 ? 100 : 10) + v) % 97; } return r === 1; };
/** Toglie i falsi allarmi; restituisce il testo trovato, eventualmente accorciato, o null. */
function buono(tipo, t) {
  if (tipo === "IBAN") {
    if (/^IT/i.test(t)) return t; // in italiano lo propongo anche se l'OCR ha sbagliato una cifra
    for (let s = t; s.replace(/ /g, "").length >= 15; s = s.replace(/ ?[A-Z0-9]+$/i, "")) if (mod97(s.replace(/ /g, "").toUpperCase())) return s;
    return null;
  }
  if (tipo === "Telefono") {
    if (/^\d{1,2}[ .\-/]\d{1,2}[ .\-/]\d{2,4}$/.test(t)) return null; // è una data
    const c = t.replace(/^(\+|00) ?39/, "").replace(/\D/g, "").length; return c >= 8 && c <= 11 ? t : null;
  }
  return t;
}
/** Cerca in un documento. `cosa`: { q: "testo" } o { dati: ["IBAN", …] }. Il riquadro copre sempre parole intere. Per ogni pagina: [{ tipo, txt, r }]. */
export function cercaTutto(pagine, cosa) {
  const lette = pagine.map((l) => { let s = ""; const w = l.map((x) => { if (s) s += " "; const a = s.length; s += x[5]; return { t: x[5], a, b: s.length, riga: x[4] }; }); return { s, w, l }; });
  const personali = cosa.dati ? trovaPersonali(lette, cosa.dati) : [];
  return lette.map(({ s, w, l }, i) => {
    const trovati = [], prendi = (tipo, a, b, txt) => {
      const usate = l.filter((_, k) => w[k].a < b && w[k].b > a); if (!usate.length) return;
      // margine: nel testo riconosciuto i riquadri sono un po' più stretti delle lettere vere
      trovati.push({ tipo, txt, r: perRiga(usate).map(([x0, y0, x1, y1]) => { const h = y1 - y0; return [x0 - h * 0.25, y0 - h * 0.3, x1 + h * 0.25, y1 + h * 0.15].map(r1); }) });
    };
    if (cosa.q !== undefined) {
      const { s: t, da } = piatto(s), k = piatto(cosa.q).s.trim(); if (!k) return [];
      for (let j = t.indexOf(k); j >= 0; j = t.indexOf(k, j + k.length)) prendi("Parola", da[j], da[j + k.length - 1] + 1, cosa.q.trim());
    }
    if (!cosa.dati) return trovati;
    const presi = [], metti = (tipo, a, b, txt) => { presi.push([a, b]); prendi(tipo, a, b, txt); }, tocca = (a, b) => presi.some(([x, y]) => a < y && b > x);
    const schema = (tipo) => { if (!cosa.dati.includes(tipo)) return; const re = new RegExp(DATI[tipo].source, DATI[tipo].flags); let m; while ((m = re.exec(s))) { const t = buono(tipo, m[0]); if (!t) continue; const a = m.index, b = a + t.length; re.lastIndex = b; if (!tocca(a, b)) metti(tipo, a, b, t); } };
    for (const t of ["IBAN", "Codice fiscale", "Email"]) schema(t);
    // un dato già coperto per intero da un altro non si ripete; se sporge, si copre anche lui
    for (const tipo of PERSONALI.slice(3).concat(PERSONALI.slice(0, 3))) for (const x of personali[i].filter((z) => z.tipo === tipo).sort((p, q) => q.b - q.a - p.b + p.a)) if (!presi.some(([a, b]) => x.a >= a && x.b <= b)) metti(tipo, x.a, x.b, s.slice(x.a, x.b).replace(/^[\s("«:]+|[\s,;:."»]+$/g, ""));
    schema("Telefono");
    return trovati;
  });
}
export const cercaSegreti = (p, cosa) => cercaTutto([paroleTutte(p)], cosa)[0];
export const testoNormale = (p) => p.toStructuredText("preserve-whitespace").asText().trim();

/* ---- oscuramento ---- */
/**
 * Annerisce nei pixel. Un segno è un riquadro { r: [x0,y0,x1,y1] } o una passata di pennarello { l: [tratto…], s: spessore },
 * dove ogni tratto è [[x,y]…]. Dopo aver dipinto controlla che ogni segno sia nero davvero: se no, non si salva niente.
 */
function annerisci(px, k, segni) {
  const W = px.getWidth(), H = px.getHeight(), st = px.getStride(), n = px.getNumberOfComponents(), by = px.getPixels(), ox = px.getX(), oy = px.getY();
  const riga = (y, a, b) => { if (b > a) by.fill(0, y * st + a * n, y * st + b * n); }, prove = [];
  const male = () => new Error("Un segno non è stato applicato: non salvo la copia");
  for (const z of segni) {
    if (z.r) {
      if (!z.r.every(Number.isFinite)) throw male();
      const [a, b, c, d] = z.r, x0 = Math.max(0, Math.floor(a * k) - ox), x1 = Math.min(W, Math.ceil(c * k) - ox); for (let y = Math.max(0, Math.floor(b * k) - oy), f = Math.min(H, Math.ceil(d * k) - oy); y < f; y++) riga(y, x0, x1);
      prove.push([((a + c) / 2) * k - ox, ((b + d) / 2) * k - oy]); continue;
    }
    const rr = (z.s * k) / 2 + 0.5;
    if (!(rr > 0) || !z.l?.length) throw male();
    for (const linea of z.l) {
      if (!linea.length || !linea.every((q) => q.length === 2 && q.every(Number.isFinite))) throw male();
      const pt = linea.map(([x, y]) => [x * k - ox, y * k - oy]); prove.push(...pt); if (pt.length === 1) pt.push(pt[0]);
      for (let i = 1; i < pt.length; i++) {
        const [ax, ay] = pt[i - 1], [bx, bv] = pt[i], vx = bx - ax, vy = bv - ay, q = vx * vx + vy * vy;
        for (let y = Math.max(0, Math.floor(Math.min(ay, bv) - rr)), f = Math.min(H, Math.ceil(Math.max(ay, bv) + rr)); y < f; y++)
          for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - rr)), g = Math.min(W, Math.ceil(Math.max(ax, bx) + rr)); x < g; x++) {
            const t = q ? Math.max(0, Math.min(1, ((x + 0.5 - ax) * vx + (y + 0.5 - ay) * vy) / q)) : 0;
            if (Math.hypot(x + 0.5 - ax - t * vx, y + 0.5 - ay - t * vy) <= rr) riga(y, x, x + 1);
          }
      }
    }
  }
  for (const [x, y] of prove) if (x >= 0 && y >= 0 && x < W && y < H && by[Math.floor(y) * st + Math.floor(x) * n]) throw male();
}
const stretto = (s) => piatto(s).s.replace(/\s+/g, "");
/**
 * Crea un documento NUOVO. Le pagine con dei segni diventano una foto con il nero dentro i pixel;
 * le altre si copiano, senza le risorse che non usano. `d` è aperto apposta: viene modificato.
 * `segni`: { pagina: [segni] }; `segreti`: testi cercati, da controllare che non siano rimasti altrove.
 */
export function oscura(mupdf, d, segni, segreti = [], avanza = () => {}, file) {
  const n = d.countPages(), toccate = Object.keys(segni).map(Number).filter((i) => i >= 0 && i < n && segni[i].length).sort((a, b) => a - b);
  if (!toccate.length) throw new Error("Segna prima cosa oscurare");
  const chiavi = segreti.map(stretto).filter((s) => s.length > 1), contiene = (t) => chiavi.some((k) => stretto(t).includes(k));
  const foto = new Map(), tenute = new Map(); let noteTolte = 0;
  // 1. le pagine da oscurare si fotografano com'è ora, annotazioni comprese
  for (const [j, i] of toccate.entries()) {
    avanza(j + 1, toccate.length);
    const p = d.loadPage(i), b = p.getBounds(), w = b[2] - b[0], h = b[3] - b[1], k = Math.min(220 / 72, Math.sqrt(12e6 / (w * h)));
    for (const a of p.getAnnotations()) if (a.getType() === "Text") { p.deleteAnnotation(a); noteTolte++; }
    const px = p.toPixmap(mupdf.Matrix.scale(k, k), mupdf.ColorSpace.DeviceRGB, false, true);
    annerisci(px, k, segni[i]); foto.set(i, { by: px.asJPEG(88).slice(), w, h }); px.destroy(); p.destroy();
  }
  // 2. nelle altre le annotazioni si mettono da parte; moduli compilati e annotazioni di altri tipi si fondono nella pagina
  for (let i = 0; i < n; i++) {
    if (foto.has(i)) continue; const p = d.loadPage(i), l = leggiSegni(p), ok = l.filter((o) => !(o.txt && contiene(o.txt)));
    noteTolte += l.length - ok.length; tenute.set(i, ok); togliSegni(p);
  }
  d.bake();
  // 3. documento nuovo: niente titolo, autore, segnalibri, allegati o vecchie versioni
  const nuovo = new mupdf.PDFDocument(), mappa = nuovo.newGraftMap();
  for (let i = 0; i < n; i++) {
    const f = foto.get(i);
    if (!f) { mappa.graftPage(-1, d, i); continue; }
    const im = new mupdf.Image(f.by), res = nuovo.addObject({ XObject: { I: nuovo.addImage(im) } });
    nuovo.insertPage(-1, nuovo.addPage([0, 0, f.w, f.h], 0, res, `q ${f.w} 0 0 ${f.h} 0 0 cm /I Do Q`)); im.destroy();
  }
  for (const [i, l] of tenute) if (l.length) mettiSegni(nuovo.loadPage(i), l, { mupdf, d: nuovo, file });
  // "sanitize" toglie le risorse non usate: senza, un'immagine condivisa fra pagine resterebbe nel file
  const by = nuovo.saveToBuffer("garbage=4,clean,sanitize,compress").asUint8Array().slice(); nuovo.destroy();
  // 4. controllo sul file finito, riaperto
  const c = mupdf.Document.openDocument(by.slice(), "application/pdf"), restano = new Map();
  if (c.countPages() !== n) throw new Error("La copia non torna: non la salvo");
  for (let i = 0; i < n; i++) {
    const p = c.loadPage(i), t = testoNormale(p);
    if (foto.has(i) && (t || p.getAnnotations().length)) throw new Error("Nella pagina oscurata è rimasto del testo: non salvo la copia");
    for (const s of segreti) if (stretto(s).length > 1 && stretto(t).includes(stretto(s))) (restano.get(s) || restano.set(s, []).get(s)).push(i);
    p.destroy();
  }
  c.destroy();
  return { by, pagine: n, toccate: toccate.length, noteTolte, restano: [...restano].map(([txt, pagine]) => ({ txt, pagine })) };
}
