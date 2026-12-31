// Archivio locale: tutto in IndexedDB. I file stanno separati dai dati, così l'elenco non li carica in memoria.
let db;
const richiesta = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function apriArchivio() {
  const r = indexedDB.open("slabpdf", 1);
  r.onupgradeneeded = () => { for (const s of ["documenti", "file", "cartelle"]) r.result.createObjectStore(s, { keyPath: s === "file" ? undefined : s === "cartelle" ? "nome" : "id" }); r.result.createObjectStore("vari"); };
  db = await richiesta(r); db.onversionchange = () => db.close(); navigator.storage?.persist?.().catch(() => {});
}
// iOS a volte chiude il collegamento all'archivio mentre l'app è in secondo piano: si riapre e si riprova
async function fai(negozi, modo, f) {
  try { return await prova(negozi, modo, f); } catch (e) { if (!/InvalidState|Unknown|Connection/i.test(`${e?.name} ${e?.message}`)) throw e; await apriArchivio(); return prova(negozi, modo, f); }
}
function prova(negozi, modo, f) {
  return new Promise((ok, no) => { const t = db.transaction(negozi, modo); let r; t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = (ev) => { const x = t.error || ev?.target?.error; no(x?.name === "QuotaExceededError" ? new Error("Spazio finito sul telefono") : x || new Error("Archivio non disponibile")); }; r = f(t); });
}
export const documenti = async () => (await fai(["documenti"], "readonly", (t) => t.objectStore("documenti").getAll())).sort((a, b) => b.data - a.data);
export const leggiFile = async (id) => { const b = await fai(["file"], "readonly", (t) => t.objectStore("file").get(id)); if (!b) throw new Error("File non trovato"); return b; };
/** Dati e file entrano nella stessa transazione: o tutti e due, o niente. */
export const salvaDoc = (d, blob) => fai(["documenti", "file"], "readwrite", (t) => { t.objectStore("file").put(blob, d.id); t.objectStore("documenti").put(d); });
const scriviDoc = (d) => fai(["documenti"], "readwrite", (t) => { t.objectStore("documenti").put(d); });
/** Su iPhone la copertina riletta dall'archivio a volte non si può più riscrivere: allora si rifà, o si lascia senza. */
export async function cambiaDoc(d) {
  try { await scriviDoc(d); } catch (e) {
    if (!d.copertina) throw e; let c = null; try { c = new Blob([await d.copertina.arrayBuffer()], { type: d.copertina.type }); } catch {}
    d.copertina = c; try { await scriviDoc(d); } catch { d.copertina = null; await scriviDoc(d); }
  }
}
/** Il cestino è un elenco a parte: eliminare e ripristinare non riscrivono il documento. */
export const butta = (id, quando) => salvaVario("c:" + id, quando);
export async function buttati() { const k = await chiaviVarie("c:"), out = new Map(); for (const x of k) out.set(x.slice(2), await leggiVario(x)); return out; }
export const eliminaDoc = (id) => fai(["documenti", "file", "vari"], "readwrite", (t) => { t.objectStore("documenti").delete(id); t.objectStore("file").delete(id); for (const k of "opfarcnwm") t.objectStore("vari").delete(`${k}:${id}`); });
/** Testi letti: in "vari", uno per documento ("o:" testo, "p:" lettura a metà, "f:" foto senza filtro da leggere). */
export async function testiSalvati() { const q = IDBKeyRange.bound("o:", "o:\uffff"), k = await fai(["vari"], "readonly", (t) => t.objectStore("vari").getAllKeys(q)), v = await fai(["vari"], "readonly", (t) => t.objectStore("vari").getAll(q)); return k.map((x, i) => [x.slice(2), v[i]]); }
export const cartelle = async () => (await fai(["cartelle"], "readonly", (t) => t.objectStore("cartelle").getAll())).sort((a, b) => a.quando - b.quando);
export const salvaCartella = (c) => fai(["cartelle"], "readwrite", (t) => { t.objectStore("cartelle").put(c); });
export const eliminaCartella = (n) => fai(["cartelle"], "readwrite", (t) => { t.objectStore("cartelle").delete(n); });
export const leggiVario = (k) => fai(["vari"], "readonly", (t) => t.objectStore("vari").get(k));
export const salvaVario = (k, v) => fai(["vari"], "readwrite", (t) => { v === undefined ? t.objectStore("vari").delete(k) : t.objectStore("vari").put(v, k); });
export const chiaviVarie = (pre) => fai(["vari"], "readonly", (t) => t.objectStore("vari").getAllKeys(IDBKeyRange.bound(pre, pre + "\uffff")));
/** Chi riscrive lo stesso documento (lettura del testo, annotazioni) si mette in fila: nessuno cancella il lavoro dell'altro. */
const code = new Map();
export function inFila(id, f) { const p = (code.get(id) || Promise.resolve()).then(f, f); code.set(id, p.catch(() => {})); return p; }
