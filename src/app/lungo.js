// Documenti lunghi: una foto o più scatti dall'alto in basso, unione e ritaglio automatici, correzione a mano.
import { $, ui, nota, apri, chiudi } from "./ui.js";
import { chiedi } from "./motori.js"; import { leggiVario, salvaVario } from "./archivio.js";
import { porta, prodotto, IDENTITA } from "../lib/unione.js";
let S, pezzi = [], on = false, occupato = false, scorre = false, persi = 0, url, urlDi;
const tieni = () => salvaVario("lungo", pezzi.length ? pezzi : undefined).catch(() => nota("Attenzione: i pezzi non si salvano, spazio finito"));
function mostra() {
  if (!on) return; const n = pezzi.length, u = pezzi[n - 1];
  $("#npag").textContent = n; $("#pila").style.visibility = n ? "" : "hidden"; $("#rifa").disabled = !n || occupato || scorre; $("#fine").disabled = !n || occupato || scorre; $("#scorri").textContent = scorre ? "Ferma" : "Scorri"; $("#scorri").disabled = occupato && !scorre;
  if (urlDi !== u?.blob) { URL.revokeObjectURL(url); urlDi = u?.blob; url = u ? URL.createObjectURL(u.blob) : ""; if (u) $("#pila img").src = url; }
  avviso();
}
function avviso() { if (on) $("#avv").textContent = scorre ? (persi > 2 ? "Ho perso il segno: torna un po' su" : "Scendi piano. In fondo tocca Ferma") : occupato ? "Unisco, tieni il telefono" : pezzi.length ? "Finito? Tocca Fine. Se no, scendi un po' e scatta" : "Uno scatto se ci sta. Se no, dall'alto tocca Scorri"; }
function attivo(v) { on = v; if (!v) scorre = false; $("#cam").classList.toggle("lungo", v); $("#lunghi").hidden = !v; urlDi = undefined; mostra(); }
/** Una presa durante lo scorrimento: entra solo se combacia di sicuro ed è avanti almeno di `passo`. */
async function presa(passo) {
  const v = S.video(); if (!v.videoWidth) return;
  const c = S.fotogramma(v), b = await createImageBitmap(c); c.width = c.height = 0;
  const u = pezzi[pezzi.length - 1], r = await chiedi("img", "pezzo", [b, u ? [u.blob] : [], passo, true], [b]);
  if (!on || ui.qui !== "cam") return;
  persi = u && !r.sicuro ? persi + 1 : 0;
  if (!r.blob) return;
  pezzi.push({ blob: r.blob, w: r.w, h: r.h, con: pezzi.length - 1, T: r.T, H: u ? prodotto(u.H, r.T) : IDENTITA }); await tieni(); navigator.vibrate?.(15);
}
async function scorri() {
  if (scorre) { scorre = false; return; }
  if (occupato || !S.video().videoWidth) return; scorre = occupato = true; persi = 0; mostra();
  try {
    while (scorre && on && ui.qui === "cam" && pezzi.length < 20) { await presa(0.3); mostra(); await new Promise((f) => setTimeout(f, 120)); }
    if (on && ui.qui === "cam") { if (pezzi.length < 20) await presa(0.06); else nota("20 pezzi è il massimo per un documento: tocca Fine"); } // l'ultima presa raccoglie il fondo
  } catch (e) { nota("Scorrimento fermato: " + e.message); }
  finally { scorre = occupato = false; mostra(); }
}
async function scatta() {
  const v = S.video(); if (occupato || !v.videoWidth) return; occupato = true; mostra();
  try {
    if (pezzi.length >= 20) throw new Error("20 pezzi è il massimo per un documento: tocca Fine");
    const c = S.fotogramma(v), b = await createImageBitmap(c); c.width = c.height = 0; $("#lampo2").animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 260 });
    const r = await chiedi("img", "pezzo", [b, pezzi.map((p) => p.blob)], [b]);
    if (r.fermo) return nota("È lo stesso punto di prima: spostati un po'");
    const nuovo = { blob: r.blob, w: r.w, h: r.h, con: Math.max(0, r.con), T: r.T };
    if (!pezzi.length) { nuovo.H = IDENTITA; pezzi.push(nuovo); await tieni(); }
    else if (r.sicuro) { nuovo.H = prodotto(pezzi[nuovo.con].H, r.T); pezzi.push(nuovo); await tieni(); }
    else apriAllinea(nuovo, false);
  } catch (e) { nota("Pezzo non riuscito: " + e.message); }
  finally { occupato = false; mostra(); }
}
function rifai() { if (!pezzi.length || occupato) return; const p = pezzi.pop(); tieni(); mostra(); nota("Ultimo pezzo tolto", () => { pezzi.push(p); tieni(); mostra(); }); }
async function fine() {
  if (occupato || !pezzi.length) return; occupato = true; mostra();
  apri("Unisco i pezzi", '<div class="lastra campo"><b><span class="attesa"></span>Ci vuole qualche secondo</b></div>');
  try { const r = await chiedi("img", "unisci", [pezzi.map(({ blob, H, w, h }) => ({ blob, H, w, h }))]); chiudi(); pezzi = []; await tieni(); occupato = false; await S.aggiungi(r); }
  catch (e) { chiudi(); nota("Unione non riuscita: " + e.message + ". I pezzi sono ancora qui."); }
  finally { occupato = false; mostra(); }
}
/* ---- allineamento a mano ---- */
// posa del pezzo nuovo rispetto al riferimento: centro, scala e rotazione
let A = null;
const matrice = ({ x, y, s, r }, w, h) => { const c = Math.cos(r) * s, n = Math.sin(r) * s; return [c, -n, x - (c * w) / 2 + (n * h) / 2, n, c, y - (n * w) / 2 - (c * h) / 2, 0, 0, 1]; };
function posaDa(T, p, rif) {
  if (!T) return { x: rif.w * 0.5, y: rif.h * 1.2, s: 1, r: 0 };
  const [x, y] = porta(T, p.w / 2, p.h / 2), [a, b] = porta(T, 0, p.h / 2), [c, d] = porta(T, p.w, p.h / 2);
  return { x, y, s: Math.hypot(c - a, d - b) / p.w, r: Math.atan2(d - b, c - a) };
}
async function apriAllinea(p, giaDentro) {
  const rif = pezzi[giaDentro ? p.con : pezzi.length - 1], con = pezzi.indexOf(rif);
  const rel = giaDentro ? p.T : p.con === con ? p.T : null;
  A = { p, giaDentro, con, rif, posa: posaDa(rel, p, rif) }; ui.vai("alli");
  $("#allit").textContent = giaDentro ? "Trascina il pezzo trasparente finché le righe coincidono. Con due dita lo ruoti e lo ingrandisci." : "Non è sicuro che combaci. Trascina il pezzo trasparente finché le righe coincidono, con due dita lo ruoti, oppure rifallo.";
  const a = A; try { a.sotto = await createImageBitmap(rif.blob); a.sopra = await createImageBitmap(p.blob); } catch (e) { nota("Non riesco ad aprire il pezzo: " + e.message); return ui.indietro(); }
  if (a !== A) return;
  const B = $("#abanco").getBoundingClientRect(), c = $("#atela"), r = Math.min(2, devicePixelRatio || 1); c.width = B.width * r; c.height = B.height * r;
  const x0 = Math.min(0, a.posa.x - p.w / 2), y0 = Math.min(0, a.posa.y - p.h / 2), x1 = Math.max(rif.w, a.posa.x + p.w / 2), y1 = Math.max(rif.h, a.posa.y + p.h / 2);
  a.k = Math.min(c.width / (x1 - x0), c.height / (y1 - y0)) * 0.94; a.ox = (c.width - (x1 - x0) * a.k) / 2 - x0 * a.k; a.oy = (c.height - (y1 - y0) * a.k) / 2 - y0 * a.k; a.r = r; disegna();
}
function disegna() {
  if (!A?.sopra) return; const c = $("#atela"), x = c.getContext("2d"), M = matrice(A.posa, A.p.w, A.p.h);
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(A.k, 0, 0, A.k, A.ox, A.oy); x.drawImage(A.sotto, 0, 0, A.rif.w, A.rif.h);
  x.transform(M[0], M[3], M[1], M[4], M[2], M[5]); x.globalAlpha = 0.55; x.drawImage(A.sopra, 0, 0, A.p.w, A.p.h); x.globalAlpha = 1; x.strokeStyle = "#2f8df2"; x.lineWidth = 3 / (A.k * A.posa.s); x.strokeRect(0, 0, A.p.w, A.p.h);
}
function lega() {
  const b = $("#abanco"), dita = new Map(), qui = (e) => { const r = $("#atela").getBoundingClientRect(); return [((e.clientX - r.left) * A.r - A.ox) / A.k, ((e.clientY - r.top) * A.r - A.oy) / A.k]; };
  b.onpointerdown = (e) => { if (!A?.sopra || dita.size > 1) return; b.setPointerCapture(e.pointerId); dita.set(e.pointerId, qui(e)); };
  b.onpointermove = (e) => {
    if (!dita.has(e.pointerId) || !A) return; const prima = [...dita.values()]; dita.set(e.pointerId, qui(e)); const dopo = [...dita.values()], q = A.posa;
    const medio = (l) => [l.reduce((t, p) => t + p[0], 0) / l.length, l.reduce((t, p) => t + p[1], 0) / l.length], m0 = medio(prima), m1 = medio(dopo);
    let s = 1, r = 0; if (dopo.length === 2) { const v = (l) => [l[1][0] - l[0][0], l[1][1] - l[0][1]], a = v(prima), z = v(dopo); s = Math.hypot(...z) / (Math.hypot(...a) || 1); r = Math.atan2(z[1], z[0]) - Math.atan2(a[1], a[0]); s = Math.max(0.5 / q.s, Math.min(2 / q.s, s)); }
    const dx = q.x - m0[0], dy = q.y - m0[1]; q.x = m1[0] + s * (dx * Math.cos(r) - dy * Math.sin(r)); q.y = m1[1] + s * (dx * Math.sin(r) + dy * Math.cos(r)); q.s *= s; q.r += r; disegna();
  };
  b.onpointerup = b.onpointercancel = (e) => dita.delete(e.pointerId);
  $("#aok").onclick = async () => { if (!A) return; const { p, con, giaDentro, posa } = A; p.con = con; p.T = matrice(posa, p.w, p.h); p.H = prodotto(pezzi[con].H, p.T); if (!giaDentro) pezzi.push(p); await tieni(); ui.indietro(); };
  $("#arifa").onclick = () => { if (!A) return; if (A.giaDentro) pezzi.splice(pezzi.indexOf(A.p), 1); tieni(); ui.indietro(); nota("Rifai lo scatto di quel tratto"); };
  ui.esce.alli = () => { A?.sotto?.close(); A?.sopra?.close(); A = null; dita.clear(); };
}
export const Lungo = {
  mostra, avviso, attivo, scatta,
  correggi() { const u = pezzi[pezzi.length - 1]; if (!u || occupato) return; if (pezzi.length < 2) return nota("Con un pezzo solo non c'è niente da allineare"); apriAllinea(u, true); },
  async avvia(scanner) {
    S = scanner; lega(); pezzi = (await leggiVario("lungo").catch(() => 0)) || [];
    $("#scorri").onclick = scorri; $("#rifa").onclick = rifai; $("#fine").onclick = fine;
  },
};
