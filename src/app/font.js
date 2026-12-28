// La lista dei caratteri (Annota e Nuovo documento), i caratteri importati e la loro copia di sicurezza.
import { nota, esc } from "./ui.js"; import * as AR from "./archivio.js"; import { chiedi } from "./motori.js";
import { FONT, quattro, senza, miei, registra, togli, leggiFont } from "../lib/caratteri.js";
const STILI = ["R", "B", "I", "BI"], GRUPPI = ["I tuoi", "Moderni", "Classici", "A mano", "Da titolo", "Da scrivere"], facce = new Map();
/** Gli stessi file del PDF anche a schermo: si scaricano solo se usati. */
function metti(nome) {
  leva(nome);
  facce.set(nome, (quattro(nome) || []).map((file, q) => {
    const f = new FontFace(nome, miei.get(file) || `url(${new URL(`vendor/office/${file}.ttf`, document.baseURI).href})`, { weight: q % 2 ? "700" : "400", style: q > 1 ? "italic" : "normal" });
    document.fonts.add(f); return f;
  }));
}
const leva = (nome) => { for (const f of facce.get(nome) || []) document.fonts.delete(f); facce.delete(nome); };
const aggiungi = (r) => { registra(r); metti(r.nome); };
export async function caricaMiei() { for (const k of await AR.chiaviVarie("ff:")) { const r = await AR.leggiVario(k); if (r) aggiungi(r); } }
/* ---- lista ---- */
let posto = null, rifai = () => {};
export function lista(attr, attivo) {
  const riga = ([n, f]) => `<div class="fr"><button ${attr}="${esc(n)}" aria-pressed="${n === attivo}"><span style='font-family:${f.css}'>${esc(n)}</span>${f.come ? `<small>${f.come}</small>` : ""}</button>${f.mio ? `<button class="ftogli" data-togli="${esc(n)}" aria-label="Togli ${esc(n)}">✕</button>` : ""}</div>`;
  const gruppi = GRUPPI.map((g) => { const l = Object.entries(FONT).filter(([, f]) => f.g === g); return l.length ? `<h3>${g}</h3>${l.map(riga).join("")}` : ""; }).join("");
  return `<div class="flista">${gruppi}<label for="ffont">Importa i tuoi font (.ttf, .otf)</label></div>`;
}
/** Dopo aver ridisegnato la barra: la lista resta dove era, e alla prima apertura mostra quello in uso. */
export function legaLista(o, ridisegna) {
  const l = o.querySelector(".flista"); if (!l) { posto = null; return; } rifai = ridisegna;
  if (posto === null) { const x = l.querySelector("[aria-pressed=true]"); if (x) l.scrollTop += x.getBoundingClientRect().top - l.getBoundingClientRect().top - l.clientHeight / 2 + 22; posto = l.scrollTop; } else l.scrollTop = posto;
  l.onscroll = () => (posto = l.scrollTop); l.addEventListener("click", () => (posto = l.scrollTop), true);
  l.querySelectorAll("[data-togli]").forEach((x) => (x.onclick = async () => {
    const nome = x.dataset.togli, k = "ff:" + nome, r = await AR.leggiVario(k); await AR.salvaVario(k); leva(nome); togli(nome); rifai();
    nota("Font tolto", async () => { await AR.salvaVario(k, r); aggiungi(r); rifai(); });
  }));
}
/* ---- importare ---- */
const libero = (n) => !Object.entries(FONT).some(([k, f]) => !f.mio && senza(k).toLowerCase() === senza(n).toLowerCase());
async function importa(file) {
  const nuovi = new Map(); let no = "";
  for (const x of file) {
    try {
      if (x.size > 20e6) throw new Error("troppo grande");
      const by = new Uint8Array(await x.arrayBuffer()), i = leggiFont(by), nome = libero(i.famiglia) ? i.famiglia : i.famiglia + " tuo";
      await chiedi("pdf", "provaFont", [by]); await new FontFace("prova", by.slice()).load();
      const r = nuovi.get(nome) || (await AR.leggiVario("ff:" + nome)) || { nome, su: i.su, giu: i.giu, file: {} };
      r.file[i.stile] = by; if (i.stile === "R") Object.assign(r, { su: i.su, giu: i.giu }); nuovi.set(nome, r);
    } catch (e) { no = `${x.name}: ${e.message}`; }
  }
  try {
    for (const r of nuovi.values()) { r.file.R ||= r.file[STILI.find((s) => r.file[s])]; await AR.salvaVario("ff:" + r.nome, r); aggiungi(r); }
  } catch (e) { no = e.message; nuovi.clear(); }
  posto = 0; rifai();
  nota(no ? "Non importato, " + no : nuovi.size === 1 ? `Aggiunto ${[...nuovi.keys()][0]}` : `Aggiunti ${nuovi.size} font`);
}
export function avviaFont() {
  for (const n of Object.keys(FONT)) metti(n);
  const i = document.createElement("input"); i.type = "file"; i.id = "ffont"; i.multiple = true; i.hidden = true; document.body.append(i);
  i.onchange = () => { const l = [...i.files]; i.value = ""; if (l.length) importa(l); };
}
/* ---- copia di sicurezza ---- */
export async function perCopia(scrivi) {
  const out = [];
  for (const [n, k] of (await AR.chiaviVarie("ff:")).entries()) { const r = await AR.leggiVario(k), stili = STILI.filter((s) => r.file[s]); for (const s of stili) scrivi(`font/${n}-${s}`, r.file[s]); out.push({ nome: r.nome, su: r.su, giu: r.giu, stili }); }
  return out;
}
export async function daCopia(elenco, z) {
  for (const [n, x] of elenco.entries()) {
    const nome = String(x.nome).replace(/[^\p{L}\p{N} ]+/gu, " ").trim().slice(0, 45), file = {}; if (!nome || !libero(nome) || (await AR.leggiVario("ff:" + nome))) continue;
    for (const s of STILI) { const by = z[`font/${n}-${s}`]; if (by) file[s] = new Uint8Array(by); }
    if (!file.R) continue; const r = { nome, su: +x.su || 0.92, giu: +x.giu || 0.25, file }; await AR.salvaVario("ff:" + nome, r); aggiungi(r);
  }
}
