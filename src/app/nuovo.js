// Scrivere un documento nuovo: diventa un PDF, resta modificabile e si esporta anche in .md.
import { $, $$, ui, u, esc, nota, mem, condividi, nomeFile, apri, chiudi, centraIn, aggiorna } from "./ui.js";
import * as AR from "./archivio.js"; import { chiedi } from "./motori.js"; import * as OCR from "./ocr.js";
import { tinte, legaTinte, VIVI } from "./segna.js"; import { FONT } from "../lib/caratteri.js"; import * as F from "./font.js"; import { CORPO, inMarkdown } from "../lib/nuovo.js";
const CORPI = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 30, 36, 48], PX = 4 / 3, BLOCCHI = /^(DIV|P|H1|H2|UL|OL|LI|BLOCKQUOTE)$/;
const AMMESSI = /^(DIV|P|H1|H2|UL|OL|LI|BR|SPAN|FONT|B|I|U|STRONG|EM|BLOCKQUOTE)$/, ATTR = /^(style|face|color|size|align)$/;
let A, doc = null, scelta = null, riga = "colori", misura = 0, orologio, fila = Promise.resolve();
const foglio = () => $("#nfoglio"), chiave = () => "w:" + (doc?.id || "new");
const esa = (css) => (css.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, "0")).join(""), rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const famiglia = (css) => { const n = css.split(",")[0].replace(/["']/g, "").trim().toLowerCase(); return Object.keys(FONT).find((k) => FONT[k].css.split(",")[0].replace(/"/g, "").toLowerCase() === n) || "Arial"; };
/** Solo i segni che l'editor sa fare: una copia di sicurezza manomessa non porta dentro altro. */
function pulito(html) {
  const d = new DOMParser().parseFromString(html, "text/html");
  for (const x of [...d.body.querySelectorAll("*")]) { if (!AMMESSI.test(x.tagName)) { x.replaceWith(d.createTextNode(x.textContent)); continue; } for (const a of [...x.attributes]) if (!ATTR.test(a.name) || /url\(/i.test(a.value)) x.removeAttribute(a.name); }
  return d.body.innerHTML;
}
/** Il contenuto dell'editor riga per riga, con lo stile che si vede a schermo. */
export function leggiRighe(radice = foglio()) {
  const out = []; let cur = null;
  const nuova = (el) => { const li = el.closest("li"), k = li && radice.contains(li) ? (li.closest("ol") ? "ol" : "ul") : el.closest("h1") ? "h1" : el.closest("h2") ? "h2" : "p"; let b = el; while (b !== radice && !BLOCCHI.test(b.tagName)) b = b.parentElement; const al = getComputedStyle(b).textAlign; out.push((cur = { k, al: /center|right|justify/.exec(al)?.[0] || "left", r: [] })); return cur; };
  const stile = (el) => { const s = getComputedStyle(el); let sott = false; for (let x = el; x && x !== radice; x = x.parentElement) if (getComputedStyle(x).textDecorationLine.includes("underline")) sott = true; return { f: famiglia(s.fontFamily), c: Math.round((parseFloat(s.fontSize) / PX) * 2) / 2, b: +s.fontWeight >= 600, i: s.fontStyle === "italic", u: sott, col: esa(s.color) }; };
  const giro = (n) => {
    if (n.nodeType === 3) { if (!n.data) return; const st = stile(n.parentElement); n.data.replace(/\u00a0/g, " ").split("\n").forEach((s, i) => { if (i) cur = null; if (s) (cur || nuova(n.parentElement)).r.push({ s, ...st }); }); return; }
    if (n.nodeType !== 1) return;
    if (n.tagName === "BR") { if (!cur) nuova(n.parentElement).r.push({ s: "", ...stile(n.parentElement) }); cur = null; return; }
    const blocco = BLOCCHI.test(n.tagName), prima = out.length; if (blocco) cur = null;
    n.childNodes.forEach(giro);
    if (blocco) { if (out.length === prima && n.tagName === "LI") nuova(n); cur = null; }
  };
  radice.childNodes.forEach(giro);
  while (out.length && !out.at(-1).r.some((z) => z.s.trim())) out.pop();
  return out;
}
const vuoto = () => !foglio().textContent.trim();
/* ---- bozza: si scrive da sola, se iOS chiude l'app non si perde niente ---- */
const salvaBozza = () => { clearTimeout(orologio); const k = chiave(), r = { titolo: $("#ntit").value, html: foglio().innerHTML }, niente = !doc && vuoto() && !r.titolo.trim(); fila = fila.then(() => AR.salvaVario(k, niente ? undefined : r)).catch(() => nota("Attenzione: la bozza non si salva, spazio finito")); return fila; };
const cambiato = () => { clearTimeout(orologio); orologio = setTimeout(salvaBozza, 600); };
let sporco = false;
/** Apre l'editor: senza documento è un foglio nuovo (o la bozza lasciata a metà). */
export async function scrivi(d = null) {
  await fila; let r = null;
  if (d) { r = await AR.leggiVario("n:" + d.id).catch(() => null); if (!r) return nota("Il testo di questo documento non c'è più"); }
  attesa = null; doc = d; const b = await AR.leggiVario(chiave()).catch(() => null), v = b || r || { titolo: "", html: "" };
  $("#ntit").value = v.titolo; foglio().innerHTML = pulito(v.html); scelta = null; sporco = false; misura = 0; riga = "colori"; $("#nbutta").hidden = !!d; ui.vai("nuovo"); barra();
  if (b) nota("Riprendo da dove eri rimasto"); else if (!d) setTimeout(() => foglio().focus(), 350);
}
/* ---- comandi ---- */
function riprendiCursore() { const f = foglio(), s = getSelection(); if (s.rangeCount && f.contains(s.anchorNode)) return; f.focus(); if (scelta) { s.removeAllRanges(); s.addRange(scelta); } else { s.selectAllChildren(f); s.collapseToEnd(); } }
const esegui = (c, v, css = false) => { riprendiCursore(); document.execCommand("styleWithCSS", false, css); document.execCommand(c, false, v); aggiusta(); cambiato(); barra(); };
/** La grandezza in iOS si sceglie solo fra sette: si usa la settima come segnaposto e si mette la misura vera. */
function aggiusta() { if (!misura) return; for (const x of foglio().querySelectorAll('font[size="7"]')) { x.removeAttribute("size"); x.style.fontSize = misura * PX + "px"; x.querySelectorAll("[style]").forEach((z) => (z.style.fontSize = "")); x.querySelectorAll("font[size]").forEach((z) => z.removeAttribute("size")); } }
// col cursore fermo la scelta vale per quello che si scriverà: la pagina non la mostra ancora, la barra sì
let attesa = null;
function inAttesa(v) { const s = getSelection(); if (!s.rangeCount || !s.isCollapsed || !foglio().contains(s.anchorNode)) return; attesa = { nodo: s.anchorNode, qui: s.anchorOffset, v: { ...attesa?.v, ...v } }; segno = ""; barra(); }
function stato() {
  const s = getSelection(), f = foglio(); let el = s.rangeCount && f.contains(s.anchorNode) ? s.anchorNode : scelta?.startContainer && f.contains(scelta.startContainer) ? scelta.startContainer : f; if (el.nodeType !== 1) el = el.parentElement;
  const c = getComputedStyle(el), si = (k) => { try { return document.queryCommandState(k); } catch { return false; } };
  if (attesa && s.rangeCount && f.contains(s.anchorNode) && (!s.isCollapsed || s.anchorNode !== attesa.nodo || s.anchorOffset !== attesa.qui)) attesa = null;
  const ora = { f: famiglia(c.fontFamily), c: Math.round(parseFloat(c.fontSize) / PX), col: rgb(esa(c.color)), b: si("bold"), i: si("italic"), u: si("underline"), ul: si("insertUnorderedList"), ol: si("insertOrderedList"), h: el.closest("h1") ? "h1" : el.closest("h2") ? "h2" : "p", al: si("justifyCenter") ? "c" : si("justifyRight") ? "d" : "s", ...attesa?.v };
  if (ora.col.every((v) => !v)) ora.col = VIVI[0]; // il nero del foglio è il primo colore della fila
  return ora;
}
const ALL = { s: ["M4 6h16M4 12h10M4 18h13", "A sinistra", "justifyCenter"], c: ["M4 6h16M7 12h10M5.5 18h13", "Al centro", "justifyRight"], d: ["M4 6h16M10 12h10M7 18h13", "A destra", "justifyLeft"] }, TITOLI = { p: ["Testo", "h1"], h1: ["Titolo", "h2"], h2: ["Sottotitolo", "div"] };
let segno = "";
function barra() {
  const e = stato(), o = $("#nsopz"), b = (k, t, on, nome) => `<button data-nf="${k}" aria-pressed="${!!on}" aria-label="${nome}">${t}</button>`;
  const nuovo = JSON.stringify([e, riga]); if (nuovo === segno && o.firstChild) return; if (o.contains(document.activeElement) && document.activeElement.type === "color") return; segno = nuovo;
  aggiorna(o, `<div class="fo">${b("h", TITOLI[e.h][0], e.h !== "p", "Testo, titolo o sottotitolo").replace("<button", '<button class="fnome"')}${b("ul", '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>', e.ul, "Elenco puntato")}${b("ol", '<svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10M4 4.500h1.500v4M4 15h2.500L4 19h2.500"/></svg>', e.ol, "Elenco numerato")}${b("a", `<svg viewBox="0 0 24 24"><path d="${ALL[e.al][0]}"/></svg>`, false, ALL[e.al][1])}</div>`
    + `<div class="fo"><button data-nf="font" class="fnome" aria-pressed="${riga === "font"}" style='font-family:${FONT[e.f].css}'>${e.f}</button><div class="fcorpo"><button data-nf="meno" aria-label="Più piccolo">−</button><button data-nf="corpi" aria-pressed="${riga === "corpi"}" aria-label="Grandezza">${e.c}</button><button data-nf="piu" aria-label="Più grande">+</button></div>${FONT[e.f].piatto ? "" : b("b", "<b>G</b>", e.b, "Grassetto")}${FONT[e.f].dritto ? "" : b("i", "<i>C</i>", e.i, "Corsivo")}${b("u", "<u>S</u>", e.u, "Sottolineato")}</div>`
    + (riga === "font" ? F.lista("data-nfont", e.f) : `<div class="fo2">${riga === "corpi" ? CORPI.map((c) => `<button data-ncorpo="${c}" aria-pressed="${c === e.c}">${c}</button>`).join("") : tinte(VIVI, e.col)}</div>`));
  centraIn(o.querySelector(".fo2"), o.querySelector(".fo2 [aria-pressed=true]"));
  F.legaLista(o, () => { segno = ""; barra(); });
  const grandezza = (c) => { misura = Math.max(6, Math.min(96, c)); riprendiCursore(); document.execCommand("styleWithCSS", false, false); if (document.queryCommandValue("fontSize") === "7") document.execCommand("fontSize", false, "3"); document.execCommand("fontSize", false, "7"); aggiusta(); cambiato(); segno = ""; barra(); inAttesa({ c: misura }); const x = $('[data-nf="corpi"]'); if (x) x.textContent = misura; };
  o.querySelectorAll("[data-nf]").forEach((x) => (x.onclick = () => {
    const k = x.dataset.nf; if (k === "font" || k === "corpi") { riga = riga === k ? "colori" : k; return barra(); }
    if (k === "meno" || k === "piu") return grandezza(($('[data-nf="corpi"]').textContent | 0) + (k === "piu" ? 1 : -1));
    if (k === "h") return esegui("formatBlock", TITOLI[e.h][1]);
    esegui({ b: "bold", i: "italic", u: "underline", ul: "insertUnorderedList", ol: "insertOrderedList", a: ALL[e.al][2] }[k]);
  }));
  o.querySelectorAll("[data-nfont]").forEach((x) => (x.onclick = () => {
    const f = x.dataset.nfont; esegui("fontName", FONT[f].css); inAttesa({ f });
    setTimeout(() => { if (riga !== "font") return; riga = "colori"; segno = ""; barra(); $('#nsopz [data-nf="font"]').classList.add("scelto"); }, 160); // il tempo di vedere la spunta
  }));
  o.querySelectorAll("[data-ncorpo]").forEach((x) => (x.onclick = () => grandezza(+x.dataset.ncorpo)));
  legaTinte(o, VIVI, (c) => { riprendiCursore(); document.execCommand("styleWithCSS", false, false); document.execCommand("foreColor", false, "#" + c.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")); cambiato(); inAttesa({ col: c }); });
}
/** I tocchi sulla barra non devono togliere la tastiera né far ingrandire lo schermo. */
function tieniTastiera(o) {
  let x, y, mosso;
  o.addEventListener("touchstart", (e) => { x = e.touches[0].clientX; y = e.touches[0].clientY; mosso = false; }, { passive: true });
  o.addEventListener("touchmove", (e) => { if (Math.hypot(e.touches[0].clientX - x, e.touches[0].clientY - y) > 10) mosso = true; }, { passive: true });
  o.addEventListener("touchend", (e) => { if (mosso || e.target.closest("input,label")) return; e.preventDefault(); e.target.closest("button")?.click(); }, { passive: false });
  o.addEventListener("mousedown", (e) => { if (!e.target.closest("input,label")) e.preventDefault(); });
}
/* ---- salvare ---- */
async function salva() {
  const b = $("#nsalva"), righe = leggiRighe(); if (!righe.length) return nota("Il documento è vuoto"); if (b.disabled) return;
  if (doc && !A.docs.includes(doc)) doc = null;
  const rec = await (doc ? AR.leggiVario("n:" + doc.id).catch(() => null) : null);
  if (rec && rec.peso !== doc.size) { const ok = await new Promise((k) => apri("Annotazioni", `<p class="nota2">Dopo averlo scritto hai modificato il PDF (annotazioni, firma o altro). Salvando il testo quelle modifiche si perdono.</p><button class="pieno grande" id="nsi">Salva lo stesso</button>`, (f) => { $("#nsi").onclick = () => { chiudi(); k(true); }; f.querySelector("[data-chiudi]").addEventListener("click", () => k(false)); })); if (!ok) return; }
  b.disabled = true; b.textContent = "Salvo";
  try {
    document.activeElement?.blur(); await salvaBozza();
    const titolo = $("#ntit").value.trim() || righe.find((x) => x.r.some((z) => z.s.trim())).r.map((z) => z.s).join("").trim().slice(0, 40), html = foglio().innerHTML, prima = chiave();
    const r = await chiedi("pdf", "daNuovo", [righe, titolo]);
    r.blob = new Blob([await r.blob.arrayBuffer()], { type: "application/pdf" }); // Safari non salva sempre il file arrivato dal worker: se ne fa una copia vera
    let d = doc;
    if (!d) { d = await A.aggiungiPdf(titolo, r.blob); d.nuovo = 1; await AR.cambiaDoc(d); }
    else { OCR.dimentica(d.id); await AR.salvaVario("o:" + d.id); d.p = r.pagine; if (titolo !== d.n) d.n = titolo; await A.sostituisci(d, r.blob); OCR.controlla(); }
    await AR.salvaVario("n:" + d.id, { titolo, html, peso: d.size }); await AR.salvaVario(prima); doc = null; sporco = false;
    ui.vai(ui.via.at(-1) === "ed" ? ui.via.pop() : "home", 1); A.apri(d);
  } catch (e) { nota("Non salvato: " + e.message + ". Il testo è ancora qui."); } finally { b.disabled = false; b.textContent = "Salva"; }
}
/** Il .md dal testo come è stato scritto. */
export async function esportaMd(d) {
  const r = await AR.leggiVario("n:" + d.id).catch(() => null); if (!r) return nota("Il testo di questo documento non c'è più");
  const x = document.createElement("div"); x.className = "nfoglio fuori"; x.innerHTML = pulito(r.html); document.body.append(x); const md = inMarkdown(leggiRighe(x)); x.remove();
  apri("Markdown", `<p class="nota2">${esc(d.n)}.md</p><button class="pieno grande" id="nmd">Salva o condividi</button>`, () => ($("#nmd").onclick = async () => { if (await condividi([new File([md], nomeFile(d.n) + ".md", { type: "text/markdown" })])) chiudi(); }));
}
export function legaNuovo(app) {
  A = app; const f = foglio(); tieniTastiera($("#nsopz"));
  f.addEventListener("input", () => { sporco = true; aggiusta(); cambiato(); });
  // si incolla solo il testo: colori e caratteri di altri siti non entrano nel documento
  f.addEventListener("paste", (e) => { e.preventDefault(); const t = e.clipboardData?.getData("text/plain"); if (t) document.execCommand("insertText", false, t.replace(/\r\n?/g, "\n")); });
  f.addEventListener("drop", (e) => e.preventDefault());
  document.addEventListener("selectionchange", () => { const s = getSelection(); if (ui.qui !== "nuovo" || !s.rangeCount || !f.contains(s.anchorNode)) return; scelta = s.getRangeAt(0).cloneRange(); barra(); });
  $("#ntit").oninput = cambiato; $("#nsalva").onclick = salva;
  $("#nbutta").onclick = () => { const h = f.innerHTML, t = $("#ntit").value; if (vuoto() && !t) return; f.innerHTML = ""; $("#ntit").value = ""; salvaBozza(); nota("Foglio svuotato", () => { f.innerHTML = h; $("#ntit").value = t; salvaBozza(); }); };
  // uscendo la bozza resta: si riprende riaprendo lo stesso documento
  ui.esce.nuovo = () => { if ($("#nsalva").disabled) return; document.activeElement?.blur(); if (sporco && !vuoto()) { salvaBozza(); nota("Bozza tenuta"); } else if (sporco) salvaBozza(); };
  document.addEventListener("visibilitychange", () => { if (document.hidden && ui.qui === "nuovo") salvaBozza(); });
}
