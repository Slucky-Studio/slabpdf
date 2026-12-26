import { servi } from "../lib/rpc.js";
import { cvPronto, quadrilateri, raddrizza, altoContrasto, grigioInRgba, filtra } from "../lib/immagini.js";
import { cercaFoglio, vediFoglio, proporzione, impronta } from "../lib/foglio.js";
import { creaRete } from "../lib/rete-foglio.js";
import { tratti, allinea, telaUnita, nuovaTela, stendi, sbianca, prodotto, IDENTITA } from "../lib/unione.js";
import { area } from "../lib/foglio.js";
import { cartaChiara } from "../lib/carta.js";
import { sagoma, striscia, dettagli, nuovoPercorso, segui, chiavi, cuci, LT } from "../lib/striscia.js";
import { scala, lunga, misura, tagliA4 } from "../lib/misure.js";
let cv, dritta, rete, percorso;
const ms = () => performance.now();
const daBitmap = (b, massimo = Infinity) => {
  if (b.data) return b; // pixel già letti dalla pagina
  const k = massimo === Infinity ? 1 : scala(b.width, b.height, massimo), w = Math.round(b.width * k), h = Math.round(b.height * k);
  const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(b, 0, 0, w, h); b.close(); const d = x.getImageData(0, 0, w, h); c.width = c.height = 0; return d;
};
const raddrizzaIntera = (d) => { const k = scala(d.width, d.height); return k === 1 ? { data: d.data, width: d.width, height: d.height } : raddrizza(cv, d.data, d.width, d.height, [{ x: 0, y: 0 }, { x: d.width, y: 0 }, { x: d.width, y: d.height }, { x: 0, y: d.height }]); };
const inBitmap = async (data, w, h) => createImageBitmap(new ImageData(data, w, h));
const INTERA = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
/** Copia ridotta per la ricerca dei bordi. */
const piccola = (d) => { const k = Math.min(1, 720 / Math.max(d.width, d.height)), a = cv.matFromImageData(d), o = new cv.Mat(), w = Math.round(d.width * k), h = Math.round(d.height * k); cv.resize(a, o, new cv.Size(w, h), 0, 0, cv.INTER_AREA); const r = { data: new Uint8ClampedArray(o.data), width: w, height: h }; a.delete(); o.delete(); return r; };
/** Copia ridotta di una tela, senza passare da tutti i pixel della foto. */
const ridotta = (c, lato) => { const k = Math.min(1, lato / Math.max(c.width, c.height)), o = new OffscreenCanvas(Math.max(1, Math.round(c.width * k)), Math.max(1, Math.round(c.height * k))), x = o.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, o.width, o.height); const d = x.getImageData(0, 0, o.width, o.height); o.width = o.height = 0; return d; };
/** Miniatura già col filtro scelto: è quella che si vede subito dopo lo scatto. */
async function vestita(d, filtro) { const c = new OffscreenCanvas(d.width, d.height); c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(filtra(cv, d.data, d.width, d.height, filtro)), d.width, d.height), 0, 0); const b = await c.convertToBlob({ type: "image/jpeg", quality: 0.85 }); c.width = c.height = 0; return b; }
/** Bordi in frazioni 0..1, oppure null. */
async function cerca(d, guida) { const { width: w, height: h } = d, r = await cercaFoglio(d.data, w, h, rete, guida && guida.map((q) => ({ x: q.x * w, y: q.y * h })), quadrilateri(cv, d.data, w, h)); return r && r.punti.map((q) => ({ x: q.x / w, y: q.y / h })); }
async function taglia(d, p, filtro) {
  const { width: W, height: H } = d, q = p.map((z) => ({ x: z.x * W, y: z.y * H })), lato = (a, b) => Math.hypot(q[a].x - q[b].x, q[a].y - q[b].y), tutta = q.every((z, i) => Math.hypot(z.x - INTERA[i].x * W, z.y - INTERA[i].y * H) < 2), r = tutta ? raddrizzaIntera(d) : raddrizza(cv, d.data, W, H, q, 3508, lunga(lato(0, 1), lato(1, 2)) ? 0 : proporzione(q, W, H)), c = new OffscreenCanvas(r.width, r.height);
  c.getContext("2d").putImageData(new ImageData(r.data, r.width, r.height), 0, 0); const vista = filtro && (await vestita(ridotta(c, 900), filtro)), blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.93 }); c.width = c.height = 0; return filtro ? { blob, vista } : blob;
}
servi({
  async carica() {
    const t = ms(); self.module = undefined; importScripts("../vendor/opencv.js");
    cv = typeof self.cv === "function" ? self.cv() : self.cv; await cvPronto(cv);
    const r = await fetch("../vendor/foglio.bin"); if (!r.ok) throw new Error("manca il modello dei bordi"); rete = creaRete(new Uint8Array(await r.arrayBuffer())); return { ms: ms() - t };
  },
  async bordi(b, prec) { const w = b.width, h = b.height, d = daBitmap(b), t = ms(), r = await vediFoglio(d.data, w, h, rete, prec); return { punti: r && r.punti, forza: r ? r.forza : 0, segno: r && impronta(d.data, w, h, r.punti), ms: ms() - t }; },
  pronto() {},
  async scansiona(b, forza, tutto) {
    const W = b.width, H = b.height, t0 = ms(), d = daBitmap(b), t1 = ms();
    let p = await cerca(piccola(d)); if (p) p = p.map((q) => ({ x: q.x * W, y: q.y * H })); const trovato = !!p;
    p ||= [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
    const t2 = ms(); dritta = raddrizza(cv, d.data, W, H, p); const t3 = ms();
    const r = { trovato, punti: p, w: dritta.width, h: dritta.height, msLettura: t1 - t0, msBordi: t2 - t1, msRaddrizza: t3 - t2 };
    const g = altoContrasto(cv, dritta.data, dritta.width, dritta.height, forza); r.msFiltro = ms() - t3;
    r.colore = await inBitmap(dritta.data, dritta.width, dritta.height);
    r.bn = await inBitmap(grigioInRgba(g), dritta.width, dritta.height);
    r.__trasferisci = [r.colore, r.bn]; if (!tutto) dritta = null; return r;
  },
  /** Scatto dell'app. `guida`: rettangolo dell'anteprima (0..1). Tiene anche la foto intera, così i bordi si possono rifare. */
  async prendi(b, guida, filtro) {
    const W = b.width, H = b.height, c = new OffscreenCanvas(W, H), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close();
    const p = (await cerca(ridotta(c, 720), guida)) || INTERA, trovato = p !== INTERA, orig = await c.convertToBlob({ type: "image/jpeg", quality: 0.92 }), d = x.getImageData(0, 0, W, H); c.width = c.height = 0;
    return { orig, punti: p, trovato, ...(await taglia(d, p, filtro || "stampa")) };
  },
  /** Subito dopo lo scatto, da una copia piccola: foglio ritagliato e col filtro. La pagina vera arriva dopo. */
  async anteprima(b, guida, filtro) {
    const d = daBitmap(b), W = d.width, H = d.height, p = guida || (await cerca(d)); if (!p) return { vista: await vestita(d, "orig") };
    const q = p.map((z) => ({ x: z.x * W, y: z.y * H })), lato = (i, j) => Math.hypot(q[i].x - q[j].x, q[i].y - q[j].y);
    return { vista: await vestita(raddrizza(cv, d.data, W, H, q, 1000, lunga(lato(0, 1), lato(1, 2)) ? 0 : proporzione(q, W, H)), filtro) };
  },
  async ritaglia(b, punti) { return { blob: await taglia(daBitmap(b), punti) }; },
  /** Gomma magica: sotto il tratto rimette la carta, con la sua luce locale. `punti` e `raggio` in frazioni. */
  async gomma(b, punti, raggio) {
    const W = b.width, H = b.height, c = new OffscreenCanvas(W, H), x = c.getContext("2d"); x.drawImage(b, 0, 0); b.close();
    const k = Math.min(1, 600 / Math.max(W, H)), p = new OffscreenCanvas(Math.round(W * k), Math.round(H * k)), px = p.getContext("2d", { willReadFrequently: true }); px.drawImage(c, 0, 0, p.width, p.height);
    const im = px.getImageData(0, 0, p.width, p.height), src = cv.matFromImageData(im), rgb = new cv.Mat(), ker = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(31, 31));
    cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB); cv.morphologyEx(rgb, rgb, cv.MORPH_CLOSE, ker); cv.medianBlur(rgb, rgb, 21); cv.cvtColor(rgb, src, cv.COLOR_RGB2RGBA);
    px.putImageData(new ImageData(new Uint8ClampedArray(src.data), p.width, p.height), 0, 0); [src, rgb, ker].forEach((m) => m.delete());
    const s = new OffscreenCanvas(W, H), sx = s.getContext("2d"); sx.drawImage(p, 0, 0, W, H); sx.globalCompositeOperation = "destination-in"; sx.lineCap = sx.lineJoin = "round"; sx.lineWidth = 2 * raggio * Math.max(W, H);
    sx.beginPath(); punti.forEach(([a, b2], i) => sx[i ? "lineTo" : "moveTo"](a * W, b2 * H)); if (punti.length === 1) sx.lineTo(punti[0][0] * W + 0.1, punti[0][1] * H); sx.stroke(); x.drawImage(s, 0, 0);
    return { blob: await c.convertToBlob({ type: "image/jpeg", quality: 0.93 }) };
  },
  /** Pulizia automatica: via ombre, grigiore e puntini isolati. I colori restano. */
  async pulisci(b) {
    const d = daBitmap(b, 3508), W = d.width, H = d.height, o = filtra(cv, d.data, W, H, "colore"), n = W * H;
    const scuro = new Uint8Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) { const v = Math.min(o[j], o[j + 1], o[j + 2]); if (v > 212) o[j] = o[j + 1] = o[j + 2] = 255; else scuro[i] = 255; }
    const bin = cv.matFromArray(H, W, cv.CV_8UC1, scuro), et = new cv.Mat(), st = new cv.Mat(), ce = new cv.Mat(), tanti = cv.connectedComponentsWithStats(bin, et, st, ce, 8, cv.CV_32S);
    const piccolo = Math.max(6, Math.round((misura(W, H) / 1000) ** 2 * 7)), eti = et.data32S, S = st.data32S, grandi = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (eti[i] && S[eti[i] * 5 + 4] >= piccolo) grandi[i] = 255;
    // un puntino vicino a una scritta è un accento o un punto: resta
    const g = cv.matFromArray(H, W, cv.CV_8UC1, grandi), l = 2 * Math.round(misura(W, H) / 200) + 1, ker = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(l, l)); cv.dilate(g, g, ker);
    const vicino = g.data; for (let i = 0, j = 0; i < n; i++, j += 4) if (eti[i] && S[eti[i] * 5 + 4] < piccolo && !vicino[i]) o[j] = o[j + 1] = o[j + 2] = 255;
    [bin, et, st, ce, g, ker].forEach((m) => m.delete());
    const c = new OffscreenCanvas(W, H); c.getContext("2d").putImageData(new ImageData(o, W, H), 0, 0); return { blob: await c.convertToBlob({ type: "image/jpeg", quality: 0.93 }) };
  },
  /** Un pezzo di documento lungo: lo salva ridotto e cerca dove va rispetto ai precedenti (dall'ultimo in giù). */
  async pezzo(b, prima) {
    const k = Math.min(1, 2200 / Math.max(b.width, b.height)), w = Math.round(b.width * k), h = Math.round(b.height * k), c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(b, 0, 0, w, h); b.close(); const d = x.getImageData(0, 0, w, h);
    let meglio = null; const mio = prima.length && tratti(cv, d.data, w, h);
    for (let i = prima.length - 1; i >= 0 && i >= prima.length - 6; i--) {
      const p = await createImageBitmap(prima[i]), q = daBitmap(p), r = allinea(cv, mio, tratti(cv, q.data, q.width, q.height));
      if (r && (!meglio || r.sicuro > meglio.sicuro || r.concordanza > meglio.concordanza)) meglio = { ...r, con: i };
      if (meglio?.sicuro) break;
    }
    // quasi fermo sul pezzo precedente: non aggiunge niente
    // quasi fermo sul pezzo precedente: non aggiunge niente
    const fermo = meglio?.sicuro && Math.hypot(meglio.dx, meglio.dy) < 0.06, blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.92 }); c.width = c.height = 0;
    return { blob, w, h, T: meglio?.H || null, con: meglio?.con ?? prima.length - 1, sicuro: !prima.length || !!meglio?.sicuro, fermo };
  },
  /* ---- scontrino ripreso scorrendo: si segue mentre si registra, si cuce alla fine ---- */
  async scorriInizia() { percorso = nuovoPercorso(); },
  /** Un fotogramma ridotto (largo 360). Falso se la carta non si vede: quel fotogramma non serve. */
  async scorriFoto(b) {
    const d = daBitmap(b), s = sagoma(cv, d.data, d.width, d.height); if (!s) return false;
    segui(cv, percorso, dettagli(cv, striscia(cv, d.data, d.width, d.height, s, LT))); return true;
  },
  async scorriChiavi() { return { k: chiavi(percorso), incerti: percorso.incerti, n: percorso.pos.length }; },
  /** `foto`: i fotogrammi interi, solo quelli scelti da scorriChiavi (nello stesso ordine). */
  async scorriCuci(foto, k) {
    let W = 0;
    const r = await cuci(cv, k, percorso.pos, async (n) => { const d = daBitmap(await createImageBitmap(foto[k.indexOf(n)])), s = sagoma(cv, d.data, d.width, d.height); if (!s) throw new Error("un fotogramma non si legge"); W ||= Math.min(1000, Math.round(s.largo)); return striscia(cv, d.data, d.width, d.height, s, W); });
    percorso = null;
    const c = new OffscreenCanvas(r.w, r.h); c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(r.data), r.w, r.h), 0, 0); const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.92 }); c.width = c.height = 0;
    return { orig: blob, blob, punti: INTERA, trovato: true, w: r.w, h: r.h };
  },
  /** Fonde i pezzi e prova a togliere il tavolo. Il risultato è una pagina come le altre: i bordi si possono rifare. */
  async unisci(pezzi) {
    const t = telaUnita(pezzi), tela = nuovaTela(t.w, t.h);
    for (const p of pezzi) { const q = daBitmap(await createImageBitmap(p.blob)); stendi(tela, q.data, q.width, q.height, prodotto(t.M, p.H)); }
    const d = { data: tela.data, width: t.w, height: t.h };
    for (let j = 3; j < d.data.length; j += 4) d.data[j] = 255; // il vuoto per ora è nero: la ricerca del foglio lo tratta da tavolo
    let coperti = 0; for (const v of tela.lontano) if (v) coperti++;
    // Prima la carta chiara; i bordi del modello valgono se prendono all'incirca la stessa zona (sono più precisi).
    let punti = null; try {
      const chiara = cartaChiara(cv, d.data, t.w, t.h)?.map((q) => ({ x: q.x / t.w, y: q.y / t.h })), modello = await cerca(piccola(d)), r = chiara && modello ? area(modello) / area(chiara) : 0;
      punti = r > 0.92 && r < 1.12 ? modello : chiara || (modello && area(modello) * t.w * t.h > coperti * 0.25 ? modello : null);
    } catch {}
    sbianca(tela);
    const c = new OffscreenCanvas(t.w, t.h); c.getContext("2d").putImageData(new ImageData(d.data, t.w, t.h), 0, 0); const orig = await c.convertToBlob({ type: "image/jpeg", quality: 0.92 }); c.width = c.height = 0;
    return { orig, punti: punti || INTERA, trovato: !!punti, blob: punti ? await taglia(d, punti) : orig, w: t.w, h: t.h };
  },
  /** Taglia una pagina lunga in fogli A4, fra una riga e l'altra. */
  async a4(b) {
    const d = daBitmap(b), W = d.width, t = tagliA4(d.data, W, d.height), H = Math.round(W * Math.SQRT2), out = [];
    const tutto = await createImageBitmap(new ImageData(d.data, W, d.height));
    for (let i = 0; i + 1 < t.length; i++) { const c = new OffscreenCanvas(W, H), x = c.getContext("2d"), alto = Math.min(H, t[i + 1] - t[i]); x.fillStyle = "#fff"; x.fillRect(0, 0, W, H); x.drawImage(tutto, 0, t[i], W, alto, 0, 0, W, alto); out.push(await c.convertToBlob({ type: "image/jpeg", quality: 0.85 })); c.width = c.height = 0; }
    tutto.close(); return out;
  },
  async cerca(b) { return { punti: await cerca(daBitmap(b, 720)) }; },
  async applica(b, nome, forza) { const d = daBitmap(b, 3508), o = await inBitmap(filtra(cv, d.data, d.width, d.height, nome, forza), d.width, d.height); return { b: o, __trasferisci: [o] }; },
  async filtra(forza) {
    const t = ms(), g = altoContrasto(cv, dritta.data, dritta.width, dritta.height, forza), m = ms() - t;
    const bn = await inBitmap(grigioInRgba(g), dritta.width, dritta.height); return { bn, ms: m, __trasferisci: [bn] };
  },
});
