// Lettura del testo in sottofondo. Una coda, una pagina per volta: si ferma mentre si scansiona e riprende da dove era rimasta.
import { ui, mem } from "./ui.js"; import * as AR from "./archivio.js"; import { chiedi, spegni } from "./motori.js";
import { scala, lunga } from "../lib/misure.js";
import { ordina, testoRighe, fondi, daTess, piatto, senzaScarti } from "../lib/lettura.js";
const testi = new Map(), coda = [], OCCUPATE = ["alli", "cam", "rev", "bor", "gom", "posa", "big"], u = (p) => new URL(p, document.baseURI).href;
let A, cambiato = () => {}, ora = null, gira = false, riposo;
const dormi = (ms) => new Promise((r) => setTimeout(r, ms)), vuoto = (t) => !t || !t.some((x) => x.trim());
export const attiva = () => mem.get("leggi", true);
/** { t: [testo per pagina], n: [scritte aggiunte sopra, per pagina], m: "pdf" | "leggero" | "preciso" | "errore", solo: 1 se il testo non sta nel PDF } */
export const testoDoc = (d) => testi.get(d.id);
const conSopra = (t, n) => (n?.trim() ? `${t.trim()}${t.trim() ? "\n\n" : ""}${n}` : t);
/** Il testo di ogni pagina insieme alle scritte aggiunte sopra (Markup di Apple, Annota, moduli). */
export const conAggiunte = (r) => (r.n?.some((x) => x) ? Array.from({ length: Math.max(r.t.length, r.n.length) }, (_, i) => conSopra(r.t[i] || "", r.n[i])) : r.t);
const sopra = async (d) => chiedi("pdf", "sopra", [await AR.leggiFile(d.id)]).catch(() => []);
/** Dopo Annota, e una volta per i documenti letti prima che le aggiunte si leggessero. */
export async function aggiunte(d) { const r = testi.get(d.id); if (!r || !d.p) return; const n = await sopra(d); if (testi.get(d.id) === r) await segna(d, { ...r, n }).catch(() => {}); cambiato(); }
export const inCorso = (d) => (ora?.d.id === d.id ? ora : coda.find((l) => l.d.id === d.id));
export const attesi = () => coda.length + (ora ? 1 : 0);
/** Mette in coda i documenti senza testo. I protetti restano fuori: il loro testo non deve finire in chiaro nell'archivio. */
export function controlla() { if (!attiva()) return; for (const d of A.docs) if (d.p && !testi.has(d.id) && !inCorso(d)) coda.push({ d, modo: "leggero", i: 0, n: d.p }); cambiato(); parti(); }
export function ferma() { for (const l of coda.splice(0)) l.no?.(new Error("lettura fermata")); if (ora && !ora.ok) ora.stop = 1; cambiato(); }
/** Lettura chiesta a mano: passa davanti alle altre. */
export function leggi(d, modo) { const c = inCorso(d); if (c === ora && ora?.modo === modo && !ora.stop) return new Promise((ok, no) => { ora.ok = ok; ora.no = no; }); if (c && c !== ora) coda.splice(coda.indexOf(c), 1); return new Promise((ok, no) => { if (ora) ora.cede = 1; coda.unshift({ d, modo, rifai: 1, i: 0, n: d.p, ok, no }); cambiato(); parti(); }); }
export function dimentica(id) { testi.delete(id); const i = coda.findIndex((l) => l.d.id === id); if (i >= 0) coda.splice(i, 1)[0].no?.(new Error("documento eliminato")); }
async function parti() {
  if (gira) return; gira = true; clearTimeout(riposo);
  try { while (coda.length) { ora = coda.shift(); cambiato(); try { const r = await lavora(ora); if (r === "cede") { ora.cede = 0; coda.push(ora); } else ora.ok?.(testi.get(ora.d.id)); } catch (e) { console.warn("lettura", e); if (A.docs.includes(ora.d) && !ora.stop && !testi.get(ora.d.id)?.t.length) { const r = { t: [], m: "errore", e: e.message }; if (/serve la rete/.test(e.message)) testi.set(ora.d.id, r); /* al prossimo avvio riprova */ else await segna(ora.d, r).catch(() => {}); } ora.no?.(e); } mem.set("leggo", null); ora = null; cambiato(); } }
  finally { gira = false; ora = null; riposo = setTimeout(() => spegni("ocr"), 15000); cambiato(); }
}
const segna = async (d, r) => { testi.set(d.id, r); await AR.salvaVario("o:" + d.id, r); };
let pause = 0;
/** Durante un lavoro pesante la lettura in sottofondo aspetta: due motori insieme possono finire la memoria del telefono. Quella chiesta a mano va avanti. */
export async function inPausa(f) { pause++; try { return await f(); } finally { pause--; } }
/** Aspetta che lo schermo sia libero. Intanto il motore si spegne: la memoria serve alla fotocamera. */
async function libero() { let s; while (OCCUPATE.includes(ui.qui) || document.hidden || ((pause || ui.qui === "segna") && !ora?.ok)) { if (!s && !document.hidden) { s = 1; spegni("ocr"); } await dormi(700); } }
async function lavora(l) {
  const { d } = l, resta = () => A.docs.includes(d); await libero(); if (!resta()) throw new Error("documento eliminato");
  const prima = mem.get("leggo"), blob = await AR.leggiFile(d.id), chiaveP = "p:" + d.id;
  const inf = await chiedi("pdf", "ocrApri", [blob]); l.n = inf.n;
  const parz = await AR.leggiVario(chiaveP).catch(() => 0), fatte = (parz?.modo === l.modo && !l.rifai) || (l.rifai && parz?.rifai && parz.modo === l.modo) ? parz.fatte : {}, t = [], fonti = l.rifai ? null : await AR.leggiVario("f:" + d.id).catch(() => 0);
  let tess, nostre = 0;
  try {
    for (let i = 0; i < inf.n; i++) {
      l.i = i; cambiato();
      const p = await chiedi("pdf", "ocrInfo", [i]);
      // una pagina che ha già il suo testo si tiene così com'è
      if (p.nostro ? !l.rifai : p.suo) { t[i] = p.testo; if (p.nostro) nostre++; continue; }
      if (!fatte[i]) {
        await libero(); if (!resta()) throw new Error("documento eliminato"); if (l.stop) throw new Error("lettura fermata"); if (l.cede) return "cede";
        const k = prima?.id === d.id && prima.i === i ? prima.k + 1 : 1; if (k > 3 && !l.rifai) throw new Error("la lettura si è interrotta più volte"); mem.set("leggo", { id: d.id, i, k });
        await chiedi("pdf", "ocrViva", [blob]); // se iOS ha chiuso il motore, il documento si riapre
        // se la foto senza filtro non si rilegge più, si legge la pagina del PDF
        const c = await immagine(i, p, fonti?.length === inf.n ? fonti[i] : null).catch((e) => { if (!fonti) throw e; console.warn("foto da leggere", e); return immagine(i, p, null); }); let pezzi = await aFette(c.tela);
        if (l.modo === "preciso") { spegni("ocr"); /* un motore alla volta: insieme pesano troppo sul telefono */ tess ||= await tesseract(); const foto = await new Promise((k2, no) => c.tela.toBlob((z) => (z ? k2(z) : no(new Error("memoria finita"))), "image/jpeg", 0.95)), { data } = await tess.recognize(foto, {}, { blocks: true }); pezzi = fondi(pezzi, daTess(data, c.tela.width, c.tela.height), c.tela.height / c.tela.width); }
        c.tela.width = c.tela.height = 0; fatte[i] = ordina(senzaScarti(pezzi)).map((r2) => r2.map(c.sposta)); await AR.salvaVario(chiaveP, { modo: l.modo, rifai: l.rifai, fatte });
      }
      t[i] = testoRighe(fatte[i]) || (p.nostro ? "" : p.testo);
    }
    const nuove = Object.keys(fatte).length; let solo = 0;
    if (nuove) {
      if (inf.intoccabile) solo = 1; // il testo resta solo nell'archivio dell'app
      else await AR.inFila(d.id, async () => { const f = await chiedi("pdf", "ocrScrivi", [await AR.leggiFile(d.id), fatte]); if (!resta()) throw new Error("documento eliminato"); if (f.pagine !== inf.n) throw new Error("il PDF riscritto non torna"); d.size = f.blob.size; await AR.salvaDoc(d, f.blob); A.riscritto?.(d, f.blob); }); // si rilegge il file: nel frattempo può essere stato annotato
    }
    await segna(d, { t, n: await sopra(d), m: nuove || nostre ? (nuove ? l.modo : testi.get(d.id)?.m || "leggero") : "pdf", ...(solo && { solo }) });
    await AR.salvaVario(chiaveP); await AR.salvaVario("f:" + d.id);
  } finally { tess?.terminate(); chiedi("pdf", "ocrChiudi").catch(() => {}); }
}
/** Il modello rimpicciolisce tutta l'immagine: una pagina lunga va letta a fette sovrapposte, o le lettere spariscono. */
async function aFette(tela) {
  const W = tela.width, H = tela.height, leggi = async (b) => (await chiedi("ocr", "pagina", [b], [b])).pezzi;
  if (!lunga(W, H) || H < W) return leggi(await createImageBitmap(tela));
  const alto = Math.round(W * 1.4), passo = Math.round(alto * 0.85), out = [];
  for (let y = 0, su = 0; su < H; y += passo) {
    const h = Math.min(alto, H - y), fine = y + h >= H, giu = fine ? H : y + passo + (alto - passo) / 2; // ogni riga appartiene alla fetta in cui sta più lontana dal taglio
    const gia = out.length;
    for (const z of await leggi(await createImageBitmap(tela, 0, y, W, h))) {
      const cy = y + (z.y + z.h / 2) * h, n = { ...z, y: (y + z.y * h) / H, h: (z.h * h) / H };
      // sul confine la stessa riga può uscire da tutte e due le fette
      const doppia = out.slice(0, gia).some((q) => { const sx = Math.min(q.x + q.w, n.x + n.w) - Math.max(q.x, n.x), sy = Math.min(q.y + q.h, n.y + n.h) - Math.max(q.y, n.y); return sx > 0.5 * Math.min(q.w, n.w) && sy > 0.5 * Math.min(q.h, n.h); });
      if (cy >= su - h * 0.01 && cy < giu + h * 0.01 && !doppia) out.push(n);
    }
    su = giu;
  }
  return out;
}
/** La pagina da leggere. Per le scansioni appena fatte si usa la foto senza filtro, che si legge meglio; `sposta` riporta le posizioni sul foglio. */
async function immagine(i, p, fonte) {
  const tela = document.createElement("canvas"), x = tela.getContext("2d");
  if (!fonte) { const { b } = await chiedi("pdf", "ocrFoto", [i, 3508]); tela.width = b.width; tela.height = b.height; x.drawImage(b, 0, 0); b.close(); return { tela, sposta: (z) => z }; }
  const b = await createImageBitmap(fonte.blob), s = fonte.giro % 180, k0 = scala(b.width, b.height), bw = Math.round(b.width * k0), bh = Math.round(b.height * k0); tela.width = s ? bh : bw; tela.height = s ? bw : bh;
  x.translate(tela.width / 2, tela.height / 2); x.rotate((fonte.giro * Math.PI) / 180); x.drawImage(b, -bw / 2, -bh / 2, bw, bh); b.close();
  const k = Math.min(p.w / tela.width, p.h / tela.height), w = (tela.width * k) / p.w, h = (tela.height * k) / p.h, dx = (1 - w) / 2, dy = (1 - h) / 2, f = (z) => ({ ...z, x: dx + z.x * w, y: dy + z.y * h, w: z.w * w, h: z.h * h, ...(z.p && { p: z.p.map(f) }) });
  return { tela, sposta: f };
}
async function tesseract() {
  const m = await import("tesseract.js"), w = await (m.createWorker || m.default.createWorker)("ita", 1, { workerPath: u("vendor/tess/worker.min.js"), corePath: u("vendor/tess/tesseract-core-simd-lstm.wasm.js"), langPath: u("vendor/tess"), workerBlobURL: false, cacheMethod: "none" });
  await w.setParameters({ tessedit_pageseg_mode: "3" }); return w;
}
/* ---- ricerca in tutti i documenti ---- */
const piatti = new WeakMap(), pian = (r) => { let p = piatti.get(r); if (!p) piatti.set(r, (p = conAggiunte(r).map((x) => piatto(x)))); return p; };
/** Documenti che contengono la frase; se nessuna pagina la ha intera, quelli con tutte le parole nella stessa pagina. */
export function cercaTesti(q) {
  const k = piatto(q).s.trim(), par = k.split(" "), out = []; if (k.length < 2) return out;
  for (const d of A.docs) {
    const r = testi.get(d.id); if (!r || vuoto(conAggiunte(r))) continue; const p = pian(r), tro = (f) => p.flatMap(({ s }, i) => (f(s) ? [i] : []));
    let pag = tro((s) => s.includes(k)), chi = k; const intera = !!pag.length; if (!intera && par.length > 1) { pag = tro((s) => par.every((x) => s.includes(x))); chi = par.reduce((a, b) => (b.length > a.length ? b : a)); }
    if (!pag.length) continue; const { s, da } = p[pag[0]], o = conAggiunte(r)[pag[0]], a = s.indexOf(chi), i = da[a], f = da[a + chi.length] ?? o.length; let su = Math.max(0, i - 28); if (su) su = Math.min(i, o.indexOf(" ", su) + 1 || su);
    out.push({ d, pag, intera, prima: (su ? "…" : "") + o.slice(su, i), trovato: o.slice(i, f), dopo: o.slice(f, f + 60) });
  }
  return out.sort((a, b) => b.intera - a.intera);
}
export async function avviaOcr(app, f) { A = app; cambiato = f; for (const [k, r] of await AR.testiSalvati()) testi.set(k, r); setTimeout(controlla, 2500); setTimeout(async () => { for (const d of [...A.docs]) if (testi.get(d.id) && !testi.get(d.id).n) { await libero(); await aggiunte(d); } }, 6000); }
