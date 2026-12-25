// Lettura del testo in sottofondo. Una coda, una pagina per volta: si ferma mentre si scansiona e riprende da dove era rimasta.
import { ui, mem } from "./ui.js"; import * as AR from "./archivio.js"; import { chiedi, spegni } from "./motori.js";
import { ordina, testoRighe, fondi, daTess, piatto, senzaScarti } from "../lib/lettura.js";
const testi = new Map(), coda = [], OCCUPATE = ["cam", "rev", "bor", "gom", "posa", "big"], u = (p) => new URL(p, document.baseURI).href;
let A, cambiato = () => {}, ora = null, gira = false, riposo;
const dormi = (ms) => new Promise((r) => setTimeout(r, ms)), vuoto = (t) => !t || !t.some((x) => x.trim());
export const attiva = () => mem.get("leggi", true);
/** { t: [testo per pagina], m: "pdf" | "leggero" | "preciso" | "errore", solo: 1 se il testo non sta nel PDF } */
export const testoDoc = (d) => testi.get(d.id);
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
/** Aspetta che lo schermo sia libero. Intanto il motore si spegne: la memoria serve alla fotocamera. */
async function libero() { let s; while (OCCUPATE.includes(ui.qui) || document.hidden) { if (!s && !document.hidden) { s = 1; spegni("ocr"); } await dormi(700); } }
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
        const c = await immagine(i, p, fonti?.length === inf.n ? fonti[i] : null), b = await createImageBitmap(c.tela), r = await chiedi("ocr", "pagina", [b], [b]); let pezzi = r.pezzi;
        if (l.modo === "preciso") { tess ||= await tesseract(); const foto = await new Promise((k2, no) => c.tela.toBlob((z) => (z ? k2(z) : no(new Error("memoria finita"))), "image/jpeg", 0.95)), { data } = await tess.recognize(foto, {}, { blocks: true }); pezzi = fondi(pezzi, daTess(data, c.tela.width, c.tela.height), c.tela.height / c.tela.width); }
        c.tela.width = c.tela.height = 0; fatte[i] = ordina(senzaScarti(pezzi)).map((r2) => r2.map(c.sposta)); await AR.salvaVario(chiaveP, { modo: l.modo, rifai: l.rifai, fatte });
      }
      t[i] = testoRighe(fatte[i]) || (p.nostro ? "" : p.testo);
    }
    const nuove = Object.keys(fatte).length; let solo = 0;
    if (nuove) {
      if (inf.intoccabile) solo = 1; // il testo resta solo nell'archivio dell'app
      else { const f = await chiedi("pdf", "ocrScrivi", [blob, fatte]); if (!resta()) throw new Error("documento eliminato"); if (f.pagine !== inf.n) throw new Error("il PDF riscritto non torna"); d.size = f.blob.size; await AR.salvaDoc(d, f.blob); A.riscritto?.(d, f.blob); }
    }
    await segna(d, { t, m: nuove || nostre ? (nuove ? l.modo : testi.get(d.id)?.m || "leggero") : "pdf", ...(solo && { solo }) });
    await AR.salvaVario(chiaveP); await AR.salvaVario("f:" + d.id);
  } finally { tess?.terminate(); chiedi("pdf", "ocrChiudi").catch(() => {}); }
}
/** La pagina da leggere. Per le scansioni appena fatte si usa la foto senza filtro, che si legge meglio; `sposta` riporta le posizioni sul foglio. */
async function immagine(i, p, fonte) {
  const tela = document.createElement("canvas"), x = tela.getContext("2d");
  if (!fonte) { const { b } = await chiedi("pdf", "ocrFoto", [i, 3508]); tela.width = b.width; tela.height = b.height; x.drawImage(b, 0, 0); b.close(); return { tela, sposta: (z) => z }; }
  const b = await createImageBitmap(fonte.blob), s = fonte.giro % 180, k0 = Math.min(1, 3508 / Math.max(b.width, b.height)), bw = Math.round(b.width * k0), bh = Math.round(b.height * k0); tela.width = s ? bh : bw; tela.height = s ? bw : bh;
  x.translate(tela.width / 2, tela.height / 2); x.rotate((fonte.giro * Math.PI) / 180); x.drawImage(b, -bw / 2, -bh / 2, bw, bh); b.close();
  const k = Math.min(p.w / tela.width, p.h / tela.height), w = (tela.width * k) / p.w, h = (tela.height * k) / p.h, dx = (1 - w) / 2, dy = (1 - h) / 2, f = (z) => ({ ...z, x: dx + z.x * w, y: dy + z.y * h, w: z.w * w, h: z.h * h, ...(z.p && { p: z.p.map(f) }) });
  return { tela, sposta: f };
}
async function tesseract() {
  const m = await import("tesseract.js"), w = await (m.createWorker || m.default.createWorker)("ita", 1, { workerPath: u("vendor/tess/worker.min.js"), corePath: u("vendor/tess/tesseract-core-simd-lstm.wasm.js"), langPath: u("vendor/tess"), workerBlobURL: false, cacheMethod: "none" });
  await w.setParameters({ tessedit_pageseg_mode: "3" }); return w;
}
/* ---- ricerca in tutti i documenti ---- */
const piatti = new WeakMap(), pian = (r) => { let p = piatti.get(r); if (!p) piatti.set(r, (p = r.t.map((x) => piatto(x)))); return p; };
/** Documenti che contengono la frase; se nessuna pagina la ha intera, quelli con tutte le parole nella stessa pagina. */
export function cercaTesti(q) {
  const k = piatto(q).s.trim(), par = k.split(" "), out = []; if (k.length < 2) return out;
  for (const d of A.docs) {
    const r = testi.get(d.id); if (!r || vuoto(r.t)) continue; const p = pian(r), tro = (f) => p.flatMap(({ s }, i) => (f(s) ? [i] : []));
    let pag = tro((s) => s.includes(k)), chi = k; const intera = !!pag.length; if (!intera && par.length > 1) { pag = tro((s) => par.every((x) => s.includes(x))); chi = par.reduce((a, b) => (b.length > a.length ? b : a)); }
    if (!pag.length) continue; const { s, da } = p[pag[0]], o = r.t[pag[0]], a = s.indexOf(chi), i = da[a], f = da[a + chi.length] ?? o.length; let su = Math.max(0, i - 28); if (su) su = Math.min(i, o.indexOf(" ", su) + 1 || su);
    out.push({ d, pag, intera, prima: (su ? "…" : "") + o.slice(su, i), trovato: o.slice(i, f), dopo: o.slice(f, f + 60) });
  }
  return out.sort((a, b) => b.intera - a.intera);
}
export async function avviaOcr(app, f) { A = app; cambiato = f; for (const [k, r] of await AR.testiSalvati()) testi.set(k, r); setTimeout(controlla, 2500); }
