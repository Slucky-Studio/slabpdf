// Schermata per annotare e per oscurare: la stessa pagina, con attrezzi diversi.
import { $, $$, ui, u, esc, nota, apri, chiudi, mem, centraIn , aggiorna } from "./ui.js";
import * as AR from "./archivio.js"; import { chiedi } from "./motori.js";
import { seleziona } from "../lib/pdf-segni.js"; import { FONT, INTERLINEA, base, fileDi, righe } from "../lib/caratteri.js"; import * as F from "./font.js"; import { piatto } from "../lib/lettura.js"; import * as OCR from "./ocr.js";
let A; export const collegaSegna = (app) => (A = app);

const ATTREZZI = {
  annota: [["evid", "evid", "Evidenzia"], ["sott", "sott", "Sottolinea"], ["barra", "barrato", "Barra"], ["disegno", "matita", "Disegna"], ["testo", "testo", "Testo"], ["nota", "appunto", "Nota"]],
  oscura: [["rett", "riquadro", "Riquadro"], ["penna", "oscura", "Pennarello"], ["parola", "cerca", "Parola"], ["dati", "dati", "Dati sensibili"]],
};
export const CHIARI = [[1, 0.85, 0], [0.45, 0.9, 0.45], [1, 0.55, 0.75], [0.45, 0.8, 1]], VIVI = [[0.06, 0.07, 0.1], [0.85, 0.12, 0.14], [0.05, 0.35, 0.85], [0.05, 0.55, 0.25], [0.95, 0.5, 0]];
const ARCO = "conic-gradient(#f33,#fb0,#3c3,#0cc,#36f,#c3f,#f33)", esa = (c) => "#" + c.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join(""), daEsa = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const css = (c) => `rgb(${c.map((v) => Math.round(v * 255))})`, copia = (x) => JSON.parse(JSON.stringify(x));
let S = null, giro = 0, serie = 0;

/** Dalla copia oscurata: riapre l'originale con gli stessi segni, da togliere con un tocco. Nella copia i dati non ci sono. */
export async function ripristina(c) {
  const r = await AR.leggiVario("m:" + c.id).catch(() => 0), d = r && A.docs.find((x) => x.id === r.da);
  if (!d) return apri("Non si può ripristinare", `<p class="nota2">Nella copia i dati oscurati non ci sono: si recuperano solo dall'originale, che ${r ? "è stato eliminato. Se è ancora fra gli Eliminati di recente, ripristinalo e riprova" : "non risulta più su questo telefono"}.</p>`);
  return segna(d, "oscura", { doc: c, segni: r.segni });
}
/** Apre il documento per annotarlo ("annota") o per oscurarne delle parti ("oscura"). `per`: la copia oscurata da rifare, coi suoi segni. */
export async function segna(d, modo, per) {
  if (!d) return nota("Scegli un documento");
  if (!d.p) return nota("Il documento è protetto: togli prima la password con Sblocca");
  const io = ++giro; S = null; $("#stela").width = 0; ui.vai("segna"); $("#stit").textContent = modo === "annota" ? "Annota" : "Oscura"; $("#spag").textContent = "Apro il documento"; $("#ssvg").innerHTML = $("#sevid").innerHTML = ""; $("#scarta").hidden = true; $("#slente").hidden = true; $("#sopz").innerHTML = $("#satt").innerHTML = "";
  $("#sfatto").textContent = modo === "annota" ? "Fatto" : per ? "Aggiorna la copia" : "Crea copia oscurata"; $("#sfatto").disabled = true;
  try {
    const r = await chiedi("pdf", "segnaApri", [await AR.leggiFile(d.id)]); if (io !== giro) return;
    const orig = r.pagine.map((p) => p.segni.map((o) => o.k)), bozza = await AR.leggiVario(chiave(modo, per?.doc || d)).catch(() => 0); if (io !== giro) return;
    // la bozza vale solo se il documento ha ancora le annotazioni da cui era partita
    const vale = bozza && (modo === "oscura" || JSON.stringify(bozza.orig) === JSON.stringify(orig));
    const segni = vale ? bozza.segni : r.pagine.map((p, i) => (modo === "annota" ? p.segni : copia(per?.segni[i] || [])));
    segni.flat().forEach((o) => (o.id = ++serie));
    S = { d, modo, per: per?.doc, fermo: r.fermo, b: r.pagine.map((p) => p.b), orig, segni, pag: 0, prima: [], dopo: [], usa: modo !== "annota" ? "rett" : ATTREZZI.annota.some((x) => x[0] === mem.get("segna")) ? mem.get("segna") : "evid", col: { evid: CHIARI[0], sott: VIVI[1], barra: VIVI[1], disegno: VIVI[1], ...mem.get("tinte") }, s: { disegno: 3, penna: 18, ...mem.get("spessori") }, sel: null, z: 1, tx: 0, ty: 0, parole: {}, fatto: 0 };
    $("#scarta").hidden = false; $("#sfatto").disabled = false; attrezzi(); await pagina(Math.min(A.paginaAperta?.(per?.doc || d) || 0, S.b.length - 1));
    if (vale && segni.some((l) => l.length)) nota(modo === "oscura" ? "Ritrovo i segni di prima" : "Ritrovo le modifiche non salvate");
  } catch (e) { if (io === giro) $("#spag").textContent = "Non si apre: " + e.message; }
}
const chiave = (modo, d) => (modo === "annota" ? "a:" : "r:") + d.id;
/** Le modifiche restano da parte finché non sono salvate: se iOS chiude l'app non si perdono. */
const bozza = (s = S) => AR.salvaVario(chiave(s.modo, s.per || s.d), s.prima.length ? { segni: s.segni, orig: s.orig } : undefined).catch(() => {});

/* ---- pagina, ingrandimento ---- */
async function pagina(i) {
  const s = S; s.pag = i; s.sel = null; s.z = 1; s.tx = s.ty = 0;
  $("#spag").textContent = `Pagina ${i + 1} di ${s.b.length}`; $("#sprima").disabled = !i; $("#sdopo").disabled = i === s.b.length - 1;
  const [x0, y0, x1, y1] = s.b[i]; for (const q of ["#ssvg", "#sevid"]) $(q).setAttribute("viewBox", `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  $("#stela").width = 0; disegna(); opzioni(); adatta();
  await dipingi();
  if (s === S && !s.parole[i]) { const l = await chiedi("pdf", "segnaParole", [i]).catch(() => []); if (s === S) s.parole[i] = l; }
}
/** La carta riempie il banco; si rifà quando cambiano le opzioni sotto. */
function adatta() {
  const [x0, y0, x1, y1] = S.b[S.pag], w = x1 - x0, h = y1 - y0, banco = $("#sbanco"), k = Math.min(banco.clientWidth / w, banco.clientHeight / h), c = $("#scarta");
  if (!(k > 0)) return; c.style.width = w * k + "px"; c.style.height = h * k + "px"; muovi();
}
let largoFatto = 0;
async function dipingi() {
  const s = S, i = s.pag, t = $("#stela"), largo = Math.min(3000, Math.round(parseFloat($("#scarta").style.width) * s.z * Math.min(3, devicePixelRatio)));
  if (t.width && largo < largoFatto * 1.3 && largo > largoFatto * 0.6) return;
  largoFatto = largo; const { b } = await chiedi("pdf", "segnaPagina", [i, largo]); if (s !== S || i !== s.pag) return b.close();
  t.width = b.width; t.height = b.height; t.getContext("2d").drawImage(b, 0, 0); b.close();
}
function muovi() {
  const c = $("#scarta"), banco = $("#sbanco"), mx = Math.max(0, (c.offsetWidth * S.z - banco.clientWidth) / 2 + 24), my = Math.max(0, (c.offsetHeight * S.z - banco.clientHeight) / 2 + 24);
  if (S.z === 1) S.tx = S.ty = 0; else { S.tx = Math.max(-mx, Math.min(mx, S.tx)); S.ty = Math.max(-my, Math.min(my, S.ty)); }
  c.style.transform = `translate(${S.tx}px,${S.ty}px) scale(${S.z})`;
}
/** Dal dito ai punti della pagina. */
function punto(e) { const r = $("#scarta").getBoundingClientRect(), [x0, y0, x1, y1] = S.b[S.pag]; return [x0 + ((e.clientX - r.left) / r.width) * (x1 - x0), y0 + ((e.clientY - r.top) / r.height) * (y1 - y0)]; }
const perPunto = () => (S.b[S.pag][2] - S.b[S.pag][0]) / $("#scarta").getBoundingClientRect().width; // punti di pagina per pixel dello schermo

/* ---- disegno sopra la pagina ---- */
const riquadri = (o) => (o.q ? o.q : o.r ? [o.r] : o.l.flatMap((l) => l.map(([x, y]) => [x - o.s / 2, y - o.s / 2, x + o.s / 2, y + o.s / 2])));
const ingombro = (o) => { const q = riquadri(o); return [Math.min(...q.map((z) => z[0])), Math.min(...q.map((z) => z[1])), Math.max(...q.map((z) => z[2])), Math.max(...q.map((z) => z[3]))]; };
const rett = ([x0, y0, x1, y1], at) => `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" ${at}/>`;
const tratto = (l, colore, s, at = "") => `<polyline points="${(l.length > 1 ? l : [l[0], l[0]]).join(" ")}" fill="none" stroke="${colore}" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round" ${at}/>`;
function svg(o) {
  if (S.modo === "oscura") return o.l ? o.l.map((l) => tratto(l, "#000", o.s, 'opacity=".78"')).join("") : rett(o.r, 'fill="#000" opacity=".78"');
  const c = css(o.c);
  if (o.t === "evid") return o.q.map((q) => rett(q, `fill="${c}" rx="2"`)).join("");
  if (o.t === "sott" || o.t === "barra") return o.q.map(([x0, y0, x1, y1]) => { const y = o.t === "sott" ? y1 - (y1 - y0) * 0.08 : (y0 + y1) / 2; return `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${c}" stroke-width="${Math.max(0.8, (y1 - y0) * 0.07)}"/>`; }).join("");
  if (o.t === "disegno") return o.l.map((l) => tratto(l, c, o.s)).join("");
  if (o.t === "testo") {
    carica(o); const x = o.a === "c" ? (o.r[0] + o.r[2]) / 2 : o.a === "d" ? o.r[2] : o.r[0], a = `x="${x}" text-anchor="${{ c: "middle", d: "end" }[o.a] || "start"}" font-size="${o.corpo}" fill="${c}" xml:space="preserve" style='${stileCss(o)}'`;
    return righe(o.txt).map((t, i) => `<text y="${o.r[1] + base(o, i)}" ${a}>${esc(t)}</text>`).join("");
  }
  const [x0, y0] = o.r; return rett([x0, y0, x0 + 20, y0 + 20], `fill="${c}" stroke="#000" stroke-width="1"`) + `<path d="M${x0 + 4} ${y0 + 6}h12M${x0 + 4} ${y0 + 10}h12M${x0 + 4} ${y0 + 14}h8" stroke="#000" stroke-width="1.4" fill="none"/>`;
}
function disegna(bozzetto) {
  if (!S) return; const l = S.segni[S.pag].filter((o) => o.id !== E?.o?.id), sel = l.find((o) => o.id === S.sel), tutti = bozzetto ? [...l, bozzetto] : l, sotto = (o) => o.t === "evid";
  $("#sevid").innerHTML = tutti.filter(sotto).map(svg).join(""); // solo l'evidenziatore si fonde con la pagina: testi e disegni restano del loro colore
  let h = tutti.filter((o) => !sotto(o)).map(svg).join("");
  if (sel) { const [x0, y0, x1, y1] = ingombro(sel), m = 4 * perPunto(); h += rett([x0 - m, y0 - m, x1 + m, y1 + m], `fill="none" stroke="#0a6bd6" stroke-width="${2 * perPunto()}" stroke-dasharray="${6 * perPunto()}"`); }
  $("#ssvg").innerHTML = h; $("#sindietro").disabled = !S.prima.length; $("#savanti").disabled = !S.dopo.length;
  if (S.modo === "oscura") { const n = S.segni.flat().length; const t = S.per ? "Aggiorna la copia" : "Crea copia oscurata"; $("#sfatto").textContent = n ? `${t} (${n === 1 ? "1 segno" : n + " segni"})` : S.per ? "Apri l'originale" : t; $("#sfatto").disabled = !n && !S.per; if ($("#sscopri")) $("#sscopri").hidden = !n; }
}
/** Ogni cambiamento passa di qui, così si può annullare. */
function cambia(f, s = S) { s.prima.push(copia(s.segni)); if (s.prima.length > 80) s.prima.shift(); s.dopo = []; f(s.segni[s.pag]); if (s === S) { disegna(); opzioni(); } bozza(s); }
const torna = (da, a) => () => { if (!S || !S[da].length) return; S[a].push(copia(S.segni)); S.segni = S[da].pop(); S.sel = null; disegna(); opzioni(); bozza(); };
function colpito(o, [x, y], tol) {
  const vicino = (l, s) => l.some(([ax, ay], i) => { const [bx, by] = l[i + 1] || [ax, ay], vx = bx - ax, vy = by - ay, q = vx * vx + vy * vy, t = q ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / q)) : 0; return Math.hypot(x - ax - t * vx, y - ay - t * vy) <= s / 2 + tol; });
  if (o.l) return o.l.some((l) => vicino(l, o.s));
  return riquadri(o).some(([x0, y0, x1, y1]) => x >= x0 - tol && x <= x1 + tol && y >= y0 - tol && y <= y1 + tol);
}
function sposta(o, dx, dy) {
  const r = (q) => [q[0] + dx, q[1] + dy, q[2] + dx, q[3] + dy];
  if (o.q) o.q = o.q.map(r); if (o.r) o.r = r(o.r); if (o.l) o.l = o.l.map((l) => l.map(([x, y]) => [x + dx, y + dy]));
  delete o.k; // non è più quello scritto nel file
}

/* ---- dita ---- */
const dita = new Map(); let az = null, pizzico = null;
function giu(e) {
  if (!S || e.target.closest("button,textarea")) return; e.preventDefault(); if (E) return void chiudiTesto(); try { $("#sbanco").setPointerCapture(e.pointerId); } catch {}
  dita.set(e.pointerId, [e.clientX, e.clientY]);
  if (dita.size === 2) { az = null; $("#slente").hidden = true; disegna(); const [a, b] = [...dita.values()]; pizzico = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: S.z, tx: S.tx, ty: S.ty }; return; }
  if (dita.size > 2) return;
  const p = punto(e), u0 = S.usa, da = { p, x: e.clientX, y: e.clientY, mosso: false }, l = [...S.segni[S.pag]].reverse(), tol = 9 * perPunto(), libero = u0 === "disegno" || u0 === "penna";
  // Un testo (o una nota) si prende toccandolo e si trascina, con qualunque attrezzo; gli altri segni dopo averli scelti con un tocco.
  const era = l.find((z) => z.id === S.sel && colpito(z, p, tol)), o = era || (!libero && l.find((z) => (z.t === "testo" || z.t === "nota") && colpito(z, p, tol)));
  if (o) { az = { ...da, t: "muovi", o: copia(o), era: !!era }; if (!era) { S.sel = o.id; disegna(); opzioni(); } return; }
  if (S.sel !== null) { S.sel = null; da.lascia = true; disegna(); opzioni(); }
  if (libero) { az = { ...da, t: "tratto", l: [p] }; disegna(nuovoTratto()); ingrandisci(p); const io = az; setTimeout(() => { if (az !== io || io.mosso || pizzico) return; const z = l.find((q) => colpito(q, p, tol)); if (!z) return; navigator.vibrate?.(10); $("#slente").hidden = true; S.sel = z.id; az = { ...da, t: "muovi", o: copia(z), era: true, preso: true }; disegna(); opzioni(); }, 480); }
  else if (u0 === "rett" || u0 === "evid" || u0 === "sott" || u0 === "barra") az = { ...da, t: u0 === "rett" ? "rett" : "sel", fino: p };
  else az = { ...da, t: "tocco", tx: S.tx, ty: S.ty };
}
const nuovoTratto = () => (S.modo === "oscura" ? { id: 0, s: S.s.penna, l: [az.l] } : { id: 0, t: "disegno", c: S.col.disegno, s: S.s.disegno, l: [az.l] });
function scelto() {
  if (az.t === "rett") { const [a, b] = [az.p, az.fino]; return { id: 0, r: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])] }; }
  let q = seleziona(S.parole[S.pag] || [], az.p, az.fino);
  if (!q.length && az.mosso) { const [a, b] = [az.p, az.fino], y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), m = Math.max(0, 14 - (y1 - y0)) / 2; q = [[Math.min(a[0], b[0]), y0 - m, Math.max(a[0], b[0]), y1 + m]]; } // senza testo: una fascia dove passa il dito
  return q.length ? { id: 0, t: S.usa, c: S.col[S.usa], q } : null;
}
function intanto(e) {
  if (!S || !dita.has(e.pointerId)) return; e.preventDefault(); dita.set(e.pointerId, [e.clientX, e.clientY]);
  if (pizzico) {
    if (dita.size < 2) return; const [a, b] = [...dita.values()], r = $("#sbanco").getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, z = Math.max(1, Math.min(6, (pizzico.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / pizzico.d)), k = z / pizzico.z;
    S.z = z; S.tx = (a[0] + b[0]) / 2 - cx - (pizzico.x - cx - pizzico.tx) * k; S.ty = (a[1] + b[1]) / 2 - cy - (pizzico.y - cy - pizzico.ty) * k; return muovi();
  }
  if (!az) return; const p = punto(e); if (Math.hypot(e.clientX - az.x, e.clientY - az.y) > 5) az.mosso = true;
  if (az.t === "tratto") { const q = az.l[az.l.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > perPunto()) az.l.push(p.map((v) => Math.round(v * 10) / 10)); disegna(nuovoTratto()); ingrandisci(p); }
  else if (az.t === "rett" || az.t === "sel") { az.fino = p; disegna(scelto()); if (az.t === "rett" && az.mosso) ingrandisci(p); }
  else if (az.t === "muovi" && az.mosso) { const o = copia(az.o); sposta(o, p[0] - az.p[0], p[1] - az.p[1]); az.nuovo = o; const l = S.segni[S.pag], j = l.findIndex((z) => z.id === o.id), vero = l[j]; l[j] = o; disegna(); l[j] = vero; }
  else if (az.t === "tocco" && az.mosso) { S.tx = az.tx + e.clientX - az.x; S.ty = az.ty + e.clientY - az.y; muovi(); }
}
function su(e) {
  if (!S || !dita.delete(e.pointerId)) return; $("#slente").hidden = true;
  if (pizzico) { if (!dita.size) { pizzico = null; dipingi(); disegna(); } return; }
  const a = az; if (!a) return; if (e.type === "pointercancel") { az = null; return disegna(); }
  if (S.modo === "oscura" && !a.mosso && (a.t === "rett" || a.t === "tratto") && scopri(a.p)); // un tocco sul nero lo toglie
  else if (a.t === "tratto") { const o = nuovoTratto(); o.id = ++serie; cambia((l) => l.push(o)); }
  else if (a.t === "rett") { const o = scelto(); if (o.r[2] - o.r[0] > 3 && o.r[3] - o.r[1] > 3) { o.id = ++serie; cambia((l) => l.push(o)); } else if (!a.mosso) scegli(a); else disegna(); }
  else if (a.t === "sel" && !a.mosso && scegli(a, true)); // un tocco su un segno lo sceglie
  else if (a.t === "sel") { const o = scelto(); if (o) { o.id = ++serie; cambia((l) => l.push(o)); } else disegna(); }
  else if (a.t === "muovi" && a.nuovo) cambia((l) => (l[l.findIndex((z) => z.id === a.nuovo.id)] = a.nuovo));
  else if (a.t === "muovi" && a.era && !a.preso && (a.o.t === "testo" || a.o.t === "nota")) scrivi(a.o.t, a.p, S.segni[S.pag].find((z) => z.id === a.o.id)); // già scelto: un altro tocco lo apre
  else if (a.t === "tocco" && !a.mosso && !a.lascia && !scegli(a, true)) scrivi(S.usa, a.p);
  az = null;
}
/** Ripristina quello che c'è sotto il dito: tutto il dato, anche se è su più righe. */
function scopri(p) {
  const su = S.segni[S.pag], o = [...su].reverse().find((z) => colpito(z, p, 6 * perPunto())); if (!o) return false; const via = su.filter((z) => z === o || colpito(z, p, 0)), id = via.map((z) => z.id), g = via.map((z) => z.g).filter(Boolean); navigator.vibrate?.(10);
  cambia(() => { S.segni[S.pag] = S.segni[S.pag].filter((z) => !id.includes(z.id) && !g.includes(z.g)); }); nota("Ripristinato"); return true;
}
/** Un tocco sopra un segno lo sceglie: poi si trascina, si cambia di colore o si elimina. */
function scegli(a, zitto) { const o = [...S.segni[S.pag]].reverse().find((z) => colpito(z, a.p, 6 * perPunto())); if (o) { S.sel = o.id; opzioni(); } if (o || !zitto) disegna(); return !!o; }
/** La stessa lente dei bordi: lontana dal dito, mostra la pagina e il nero che si sta mettendo. */
function ingrandisci(p) {
  const t = $("#stela"); if (S.modo !== "oscura" || !t.width) return; const c = $("#slente"), L = 260, z = (130 / 2.6) * perPunto(), x = c.getContext("2d"), [x0, y0, x1, y1] = S.b[S.pag], q = t.width / (x1 - x0), k = L / z;
  c.width = c.height = L; x.fillStyle = "#10161f"; x.fillRect(0, 0, L, L); x.imageSmoothingQuality = "high"; x.drawImage(t, (p[0] - z / 2 - x0) * q, (p[1] - z / 2 - y0) * q, z * q, z * q, 0, 0, L, L);
  x.setTransform(k, 0, 0, k, L / 2 - p[0] * k, L / 2 - p[1] * k); x.lineCap = x.lineJoin = "round"; const nuovo = az.t === "rett" ? scelto() : nuovoTratto();
  for (const o of [...S.segni[S.pag], nuovo]) { x.globalAlpha = 0.7; x.fillStyle = x.strokeStyle = "#000"; if (o.r) x.fillRect(o.r[0], o.r[1], o.r[2] - o.r[0], o.r[3] - o.r[1]); else for (const l of o.l) { x.lineWidth = o.s; x.beginPath(); l.forEach(([a, b], i) => x[i ? "lineTo" : "moveTo"](a, b)); if (l.length === 1) x.lineTo(l[0][0] + 0.01, l[0][1]); x.stroke(); } }
  x.globalAlpha = 1; x.strokeStyle = "#3a97f4"; x.lineWidth = 4 / k; x.beginPath(); if (nuovo.r) x.rect(nuovo.r[0], nuovo.r[1], nuovo.r[2] - nuovo.r[0], nuovo.r[3] - nuovo.r[1]); else x.arc(p[0], p[1], nuovo.s / 2, 0, 7); x.stroke();
  const B = $("#sbanco").getBoundingClientRect(), R = $("#scarta").getBoundingClientRect(), sx = R.left + ((p[0] - x0) / (x1 - x0)) * R.width - B.left < B.width / 2, su_ = R.top + ((p[1] - y0) / (y1 - y0)) * R.height - B.top < B.height / 2;
  c.hidden = false; c.style.left = sx ? "auto" : "8px"; c.style.right = sx ? "8px" : "auto"; c.style.top = su_ ? "auto" : "8px"; c.style.bottom = su_ ? "8px" : "auto";
}

/* ---- testo: si scrive direttamente sulla pagina ---- */
const CORPI = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72, 96];
const stileCss = (o) => `font-family:${(FONT[o.f] || FONT.Arial).css};font-weight:${o.b ? 700 : 400};font-style:${o.i ? "italic" : "normal"};text-decoration:${o.u ? "underline" : "none"}`;
const caricati = new Set();
/** I caratteri dell'anteprima sono gli stessi file che finiranno nel PDF: quando arrivano si ridisegna. */
function carica(o) {
  if (!fileDi(o)) return; const k = `${o.i ? "italic " : ""}${o.b ? 700 : 400} 16px "${o.f}"`; if (caricati.has(k)) return; caricati.add(k);
  document.fonts.load(k).then(() => { if (S) { disegna(); if (E) crescere(); } }).catch(() => caricati.delete(k));
}
/** Va a capo da solo, così la scritta nel PDF ha le stesse righe che si vedono qui. */
let misuratore; // una tela sola: crearne una a ogni lettera appesantisce Safari
function impagina(txt, o, max) {
  const g = (misuratore ||= document.createElement("canvas").getContext("2d")); g.font = `${o.i ? "italic " : ""}${o.b ? 700 : 400} ${o.corpo * 4}px ${(FONT[o.f] || FONT.Arial).css}`; const largo = (t) => g.measureText(t).width / 4;
  const l = righe(txt).flatMap((r) => { const out = [""]; for (let w of r.split(" ")) { const k = out.length - 1, n = out[k] || k ? (out[k] ? out[k] + " " + w : w) : w; if (largo(n) <= max) { out[k] = n; continue; } if (out[k]) out.push(""); while (largo(w) > max && w.length > 1) { let j = w.length - 1; while (j > 1 && largo(w.slice(0, j)) > max) j--; out[out.length - 1] = w.slice(0, j); out.push(""); w = w.slice(j); } out[out.length - 1] = w; } return out; });
  return { txt: l.join("\n"), w: Math.max(...l.map(largo)) + 1, h: l.length * o.corpo * INTERLINEA, piene: l.length > righe(txt).length };
}
let E = null; // testo in scrittura: { s, o, st, x, y, max, riga }
function scriviTesto(p, o) {
  const s = S, [x0, y0, x1] = s.b[s.pag], st = o ? { f: o.f || "Arial", b: !!o.b, i: !!o.i, u: !!o.u, a: o.a || "s", corpo: o.corpo, c: o.c } : { f: "Arial", b: false, i: false, u: false, a: "s", corpo: 14, c: VIVI[0], ...mem.get("stile") };
  const y = o ? o.r[1] : Math.max(y0, p[1] - st.corpo * 0.6), x = o ? o.r[0] : Math.max(x0, Math.min(p[0], x1 - 60));
  E = { s, o, st, x, y, prima: { z: s.z, tx: s.tx, ty: s.ty }, riga: "colori" }; E.max = Math.max(60, x1 - x - 8, o ? o.r[2] - o.r[0] : 0);
  s.sel = null; $("#segna").classList.add("scrive"); $("#stit").textContent = "Testo"; $("#stvia").style.visibility = o ? "" : "hidden";
  const t = document.createElement("textarea"); t.id = "stx"; t.value = o ? o.g ?? righe(o.txt).join("\n") : ""; t.maxLength = 2000; t.setAttribute("aria-label", "Testo da scrivere"); t.setAttribute("autocapitalize", "sentences"); t.spellcheck = false; $("#scarta").append(t);
  t.oninput = crescere; disegna(); formato(); crescere(); t.focus({ preventScroll: true }); if (o) t.setSelectionRange(t.value.length, t.value.length);
}
/** Il riquadro segue il testo; la pagina si avvicina quanto basta per leggere bene. */
function crescere() {
  if (!E) return; const t = $("#stx"), { st } = E, [x0, y0, x1, y1] = E.s.b[E.s.pag], c = $("#scarta"), k = parseFloat(c.style.width) / (x1 - x0), px = st.corpo * k, F = Math.max(16, px), sc = px / F; // sotto i 16px iOS ingrandirebbe tutta la pagina
  carica(st); E.m = impagina(t.value || " ", st, E.max); const w = E.m.piene ? E.max : Math.max(E.m.w, st.corpo * 0.6);
  // centrato e a destra crescono dal lato giusto, senza uscire dalla pagina
  E.w = w; E.sx = E.o && st.a !== "s" ? Math.max(x0, st.a === "c" ? (E.o.r[0] + E.o.r[2] - w) / 2 : E.o.r[2] - w) : E.x;
  t.style.cssText = `${stileCss(st)};color:${css(st.c)};text-align:${{ s: "left", c: "center", d: "right" }[st.a]};font-size:${F}px;line-height:${INTERLINEA};left:${(E.sx - x0) * k}px;top:${(E.y - y0) * k}px;width:${((w + st.corpo * 0.12) * k) / sc}px;height:${(E.m.h * k) / sc}px;transform:scale(${sc})`;
  t.style.setProperty("--b", 1.5 / (sc * E.s.z) + "px"); inquadra(k);
}
function inquadra(k) {
  const s = E.s, B = $("#sbanco"), c = $("#scarta"), [x0, y0, x1, y1] = s.b[s.pag]; if (!B.clientHeight) return;
  // l'ingrandimento si decide una volta sola: cambiando grandezza del testo la pagina non deve muoversi avanti e indietro
  E.z ??= Math.max(E.prima.z, Math.min(3, 19 / (E.st.corpo * k)));
  s.z = E.z; const W = c.offsetWidth * s.z, H = c.offsetHeight * s.z, l = (B.clientWidth - W) / 2, a = (c.offsetTop - B.offsetTop || (B.clientHeight - c.offsetHeight) / 2) + (c.offsetHeight - H) / 2;
  const sx = (E.sx - x0) * k * s.z, w = E.w * k * s.z, su = (E.y - y0) * k * s.z, h = E.m.h * k * s.z;
  // anche la posizione si decide all'inizio; poi la pagina si alza soltanto se il testo finirebbe sotto la tastiera
  E.posto ??= { tx: W <= B.clientWidth ? 0 : Math.max(B.clientWidth - W - l - 14, Math.min(14 - l, (w < B.clientWidth - 40 ? (B.clientWidth - w) / 2 : 20) - sx - l)), ty: Math.min(B.clientHeight * 0.3, B.clientHeight - h - 20) - su - a };
  s.tx = E.posto.tx; s.ty = Math.min(E.posto.ty, B.clientHeight - h - 20 - su - a);
  c.style.transform = `translate(${s.tx}px,${s.ty}px) scale(${s.z})`; clearTimeout(E.nitida); E.nitida = setTimeout(() => S === s && dipingi(), 250);
}
/** Barra del formato, sopra la tastiera: i tocchi non tolgono il cursore dal testo. */
function formato() {
  const { st } = E, o = $("#sopz"), b = (k, t, on, nome) => `<button data-fo="${k}" aria-pressed="${!!on}" aria-label="${nome}">${t}</button>`, ALL = { s: ["M4 6h16M4 12h10M4 18h13", "A sinistra"], c: ["M4 6h16M7 12h10M5.500 18h13", "Al centro"], d: ["M4 6h16M10 12h10M7 18h13", "A destra"] };
  aggiorna(o, `<div class="fo"><button data-fo="font" class="fnome" aria-pressed="${E.riga === "font"}" style='font-family:${(FONT[st.f] || FONT.Arial).css}'>${st.f}</button><div class="fcorpo"><button data-fo="meno" aria-label="Più piccolo">−</button><button data-fo="corpi" aria-pressed="${E.riga === "corpi"}" aria-label="Grandezza">${st.corpo}</button><button data-fo="piu" aria-label="Più grande">+</button></div>${FONT[st.f]?.piatto ? "" : b("b", "<b>G</b>", st.b, "Grassetto")}${FONT[st.f]?.dritto ? "" : b("i", "<i>C</i>", st.i, "Corsivo")}${b("u", "<u>S</u>", st.u, "Sottolineato")}${b("a", `<svg viewBox="0 0 24 24"><path d="${ALL[st.a][0]}"/></svg>`, false, ALL[st.a][1])}</div>`
    + (E.riga === "font" ? F.lista("data-font", st.f) : `<div class="fo2">${E.riga === "corpi" ? CORPI.map((c) => `<button data-corpo="${c}" aria-pressed="${c === st.corpo}">${c}</button>`).join("") : tinte(VIVI, st.c)}</div>`));
  F.legaLista(o, () => { if (!E) return; if (!FONT[E.st.f]) E.st.f = "Arial"; formato(); crescere(); });
  centraIn(o.querySelector(".fo2"), o.querySelector(".fo2 [aria-pressed=true]"));
  const cambiato = () => { mem.set("stile", E.st); formato(); crescere(); };
  const soloNumero = () => { mem.set("stile", st); o.querySelector('[data-fo="corpi"]').textContent = st.corpo; o.querySelectorAll("[data-corpo]").forEach((x) => x.setAttribute("aria-pressed", +x.dataset.corpo === st.corpo)); crescere(); };
  o.querySelectorAll("button").forEach((x) => (x.onpointerdown = (e) => e.preventDefault()));
  o.querySelectorAll("[data-fo]").forEach((x) => (x.onclick = () => {
    const k = x.dataset.fo; if (k === "font" || k === "corpi") { E.riga = E.riga === k ? "colori" : k; formato(); return crescere(); }
    if (k === "meno" || k === "piu") { st.corpo = Math.max(4, Math.min(200, st.corpo + (k === "piu" ? 1 : -1))); return soloNumero(); } if (k === "a") st.a = { s: "c", c: "d", d: "s" }[st.a]; else st[k] = !st[k]; cambiato();
  }));
  o.querySelectorAll("[data-font]").forEach((x) => (x.onclick = () => { st.f = x.dataset.font; if (FONT[st.f].dritto) st.i = false; if (FONT[st.f].piatto) st.b = false; cambiato(); const ora = E;
    setTimeout(() => { if (E !== ora || E.riga !== "font") return; E.riga = "colori"; formato(); crescere(); $('#sopz [data-fo="font"]').classList.add("scelto"); }, 160); // il tempo di vedere la spunta
  }));
  o.querySelectorAll("[data-corpo]").forEach((x) => (x.onclick = () => { st.corpo = +x.dataset.corpo; cambiato(); }));
  legaTinte(o, VIVI, (c, vivo) => { st.c = c; if (vivo) { mem.set("stile", st); crescere(); } else cambiato(); });
}
/** Mentre si scrive, i tocchi sulla barra non devono togliere la tastiera né far ingrandire lo schermo (doppio tocco di iOS). */
function tieniTastiera(o) {
  let x, y, mosso;
  o.addEventListener("touchstart", (e) => { x = e.touches[0].clientX; y = e.touches[0].clientY; mosso = false; }, { passive: true });
  o.addEventListener("touchmove", (e) => { if (Math.hypot(e.touches[0].clientX - x, e.touches[0].clientY - y) > 10) mosso = true; }, { passive: true });
  o.addEventListener("touchend", (e) => { if (!E || mosso || e.target.closest("input,label")) return; e.preventDefault(); e.target.closest("button")?.click(); }, { passive: false });
  o.addEventListener("mousedown", (e) => { if (E && !e.target.closest("input,label")) e.preventDefault(); });
}
/** Finito di scrivere: il testo entra nella pagina. Vuoto = niente, o eliminato se c'era. */
function chiudiTesto(elimina) {
  const e = E; if (!e) return; const t = $("#stx"), v = elimina ? "" : t.value.replace(/\s+$/, ""), { s, o, st } = e, [x0, y0, x1, y1] = s.b[s.pag]; E = null; clearTimeout(e.nitida); t.remove(); $("#segna").classList.remove("scrive"); $("#stit").textContent = "Annota"; Object.assign(s, e.prima);
  if (S !== s && !s.chiude) return;
  if (!v.trim()) { if (o) cambia(() => (s.segni[s.pag] = s.segni[s.pag].filter((z) => z.id !== o.id)), s); }
  else {
    const m = impagina(v, st, e.max), sx = o && st.a !== "s" ? e.sx : e.x, px = Math.max(x0, Math.min(sx, x1 - m.w)), py = Math.max(y0, Math.min(e.y, y1 - m.h)), n = { t: "testo", ...st, r: [px, py, px + m.w, py + m.h], txt: m.txt, ...(m.txt !== v && { g: v }), id: o?.id ?? ++serie };
    const uguale = o && ["f", "b", "i", "u", "a", "corpo", "txt"].every((k) => (o[k] ?? { f: "Arial", a: "s", b: false, i: false, u: false }[k]) === n[k]) && css(o.c) === css(n.c);
    if (!uguale) cambia((l) => (o ? (l[l.findIndex((z) => z.id === o.id)] = n) : l.push(n)), s);
  }
  if (S === s) { attrezzi(); disegna(); opzioni(); adatta(); dipingi(); }
}
/* ---- colori: i cinque di base e quello che vuoi ---- */
export const tinte = (l, ora) => { const i = l.findIndex((c) => css(c) === css(ora)); return `<div class="tinte">${l.map((c, j) => `<button data-k="${j}" aria-pressed="${i === j}" aria-label="Colore ${j + 1}" style="--t:${css(c)}"></button>`).join("")}<label class="tinta" data-suo="${i < 0}" style="--t:${i < 0 ? css(ora) : "transparent"};--arco:${ARCO}"><input type="color" value="${esa(ora)}" aria-label="Scegli un altro colore"></label></div>`; };
export function legaTinte(o, l, f) {
  o.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => f(l[+b.dataset.k])));
  const i = o.querySelector("input[type=color]"); if (!i) return; const z = i.parentElement;
  i.oninput = () => { z.style.setProperty("--t", i.value); z.dataset.suo = true; o.querySelectorAll("[data-k]").forEach((b) => b.setAttribute("aria-pressed", false)); f(daEsa(i.value), true); }; i.onchange = () => f(daEsa(i.value));
}
/* ---- note ---- */
function scrivi(tipo, p, o) {
  if (tipo === "testo") return scriviTesto(p, o);
  const s = S;
  apri("Nota", `<textarea class="scrivi alta" id="snx" rows="4" maxlength="1000" aria-label="Testo della nota">${esc(o?.txt?.replace(/\r\n?/g, "\n") || "")}</textarea><button class="pieno grande" id="snok">${o ? "Salva" : "Aggiungi"}</button>${o ? '<button class="lastra grande" id="snvia" style="margin-top:12px">Elimina</button>' : ""}`, () => {
    if (o) $("#snvia").onclick = () => { chiudi(); if (S === s) cambia(() => { s.segni[s.pag] = s.segni[s.pag].filter((z) => z.id !== o.id); s.sel = null; }); };
    $("#snok").onclick = () => {
      const v = $("#snx").value.trim(); if (!v) return nota("Scrivi qualcosa"); chiudi(); if (S !== s) return;
      const n = { t: "nota", c: [1, 0.8, 0], r: o?.r || [p[0] - 10, p[1] - 10, p[0] + 10, p[1] + 10], txt: v, id: o?.id ?? ++serie }; cambia((l) => (o ? (l[l.findIndex((z) => z.id === o.id)] = n) : l.push(n)));
    };
    $("#snx").focus();
  });
}

/* ---- cerca cosa oscurare ---- */
const GRUPPI = [["Persona", ["Nome e cognome", "Indirizzo", "Data e luogo di nascita", "Codice fiscale"]], ["Contatti", ["Telefono", "Email"]], ["Denaro", ["IBAN", "Carta di pagamento", "Partita IVA"]], ["Documenti e codici", ["Documento d'identità", "Tessera sanitaria", "Targa", "Codici cliente e utenza", "Password e PIN"]]];
function cercaParola() {
  apri("Oscura una parola", `<p class="nota2">Segna tutti i punti in cui compare, in ogni pagina. Poi controlli prima di confermare.</p><input class="scrivi" id="sq" autocomplete="off" autocapitalize="off" maxlength="80" aria-label="Parola o frase"><button class="pieno grande" id="sqok" style="margin-top:14px">Cerca</button><div id="sris"></div>`, () => { $("#sqok").onclick = () => { const q = $("#sq").value.trim(); if (q.length < 2) return nota("Scrivi almeno 2 lettere"); $("#sq").blur(); cerca({ q }); }; $("#sq").focus(); });
}
/** I tipi di dati da cercare, da accendere e spegnere: la scelta resta per la volta dopo. */
export const tipiDati = () => { const spenti = mem.get("datiNo") || []; return GRUPPI.map(([n, l]) => `<div class="gruppo">${n}</div><div class="tipi">${l.map((t) => `<button class="lastra" role="switch" data-tp="${t}" aria-checked="${!spenti.includes(t)}"><span class="tic">${u("ok")}</span>${t}</button>`).join("")}</div>`).join(""); };
export const legaTipi = (f) => f.querySelectorAll("[data-tp]").forEach((b) => (b.onclick = () => { b.setAttribute("aria-checked", b.getAttribute("aria-checked") !== "true"); mem.set("datiNo", [...f.querySelectorAll("[data-tp][aria-checked=false]")].map((x) => x.dataset.tp)); }));
const tipiAccesi = (f) => [...f.querySelectorAll("[data-tp][aria-checked=true]")].map((b) => b.dataset.tp);
const nuovoGruppo = () => Date.now().toString(36) + ++serie;
/** Crea la copia oscurata accanto all'originale e ricorda da dove viene, per poterla rifare. */
async function nuovaCopia(d, segni) {
  const l = Object.fromEntries(segni.map((x, i) => [i, x]).filter(([, x]) => x.length).map(([i, x]) => [i, x.map((o) => (o.r ? { r: o.r } : { l: o.l, s: o.s }))])), segreti = [...new Set(segni.flat().map((o) => o.txt).filter(Boolean))];
  const r = await chiedi("pdf", "segnaOscura", [await AR.leggiFile(d.id), l, segreti]), nuovo = await A.aggiungiPdf(`${d.n} (oscurato)`, r.blob, { c: d.c });
  nuovo.osc = 1; await AR.cambiaDoc(nuovo); await AR.salvaVario("m:" + nuovo.id, { da: d.id, segni }); return { r, nuovo, segreti };
}
/** Oscura più documenti insieme: una ricerca sola, un elenco da controllare, poi una copia per ognuno. `f`: dove stanno i tipi; `es`: dove va l'esito. */
export async function oscuraTanti(docs, f, es, b) {
  const dati = tipiAccesi(f), q = f.querySelector("#oqp").value.trim(); if (!dati.length && q.length < 2) return nota("Accendi almeno un tipo o scrivi una parola");
  const lavora = (t) => (es.innerHTML = `<div class="lastra campo"><b style="margin:0"><span class="attesa"></span>${t}</b></div>`), saltati = [], cieche = [], gruppi = new Map(), righe = (l) => l.map(([n, t]) => `<div class="voce"><div><b>${esc(n)}</b><small>${esc(t)}</small></div></div>`).join("");
  b.disabled = true; lavora("Cerco"); b.scrollIntoView({ block: "end", behavior: "smooth" });
  for (const [i, d] of docs.entries()) try {
    const dove = `File ${i + 1} di ${docs.length}: ${esc(d.n)}`; lavora(dove); if (!d.p) throw new Error("protetto da password: togli prima la password con Sblocca");
    const cerca = async () => { const by = await AR.leggiFile(d.id), l = []; if (dati.length) l.push(await chiedi("pdf", "segnaCerca", [by, { dati }])); if (q.length > 1) l.push(await chiedi("pdf", "segnaCerca", [by, { q }])); return { trovati: l.flatMap((x) => x.trovati), senzaTesto: l[0].senzaTesto }; };
    let r = await cerca();
    // una scansione mai letta si legge prima: senza testo la ricerca non vede niente
    if (r.senzaTesto.length && !(OCR.testoDoc(d) && OCR.testoDoc(d).m !== "errore")) { await A.leggiTesto(d, "leggero", (l) => lavora(`${dove}. Leggo la pagina ${l.i + 1} di ${l.n}`)); r = await cerca(); }
    if (r.senzaTesto.length) cieche.push([d.n, `Pagina ${r.senzaTesto.map((x) => x + 1).join(", ")}`]);
    for (const x of r.trovati) { const k = x.tipo + "|" + x.txt.replace(/\s/g, "").toLowerCase(), g = gruppi.get(k) || gruppi.set(k, { tipo: x.tipo, txt: x.txt, l: [], si: true }).get(k); g.l.push({ ...x, d }); }
  } catch (e) { saltati.push([d.n, e.message]); }
  b.disabled = false; if (!es.isConnected) return;
  const ordine = ["Parola", ...GRUPPI.flatMap((x) => x[1])], g = [...gruppi.values()].sort((x, y) => ordine.indexOf(x.tipo) - ordine.indexOf(y.tipo)), avvisi = (saltati.length ? `<div class="gruppo">Saltati</div><div class="lastra lista">${righe(saltati)}</div>` : "") + (cieche.length ? `<div class="gruppo">Pagine senza testo: controllale a occhio</div><div class="lastra lista">${righe(cieche)}</div>` : "");
  es.innerHTML = (g.length ? `<div class="gruppo">Trovati: togli la spunta a quello che vuoi lasciare</div><div class="lastra lista">${g.map((z, i) => { const n = new Set(z.l.map((x) => x.d.id)).size; return `<button class="voce" role="checkbox" data-g="${i}" aria-checked="true" aria-pressed="true"><div><b>${esc(z.txt)}</b><small>${z.tipo === "Parola" ? "" : z.tipo + ", "}${z.l.length === 1 ? "1 volta" : z.l.length + " volte"}, ${n === 1 ? "in " + esc(z.l[0].d.n) : `in ${n} file`}</small></div><span class="tic">${u("ok")}</span></button>`; }).join("")}</div>` : '<div class="lastra campo"><b style="margin:0">Non ho trovato niente da oscurare.</b></div>') + avvisi + (g.length ? '<button class="pieno grande" id="ocrea" style="margin-top:14px"></button><p class="nota2" style="margin-top:12px">Le pagine toccate diventano immagini. Gli originali restano come sono.</p>' : "");
  es.scrollIntoView({ behavior: "smooth", block: "start" }); if (!g.length) return;
  const crea = $("#ocrea"), quali = () => docs.filter((d) => g.some((z) => z.si && z.l.some((x) => x.d === d))), conta = () => { const n = quali().length; crea.textContent = n === 1 ? "Crea 1 copia oscurata" : `Crea ${n} copie oscurate`; crea.disabled = !n; }; conta();
  es.querySelectorAll("[data-g]").forEach((x) => (x.onclick = () => { const z = g[+x.dataset.g]; z.si = !z.si; x.setAttribute("aria-checked", z.si); x.setAttribute("aria-pressed", z.si); conta(); }));
  crea.onclick = () => OCR.inPausa(async () => {
    const l = quali(), fatti = [], persi = [], resti = []; b.disabled = true;
    for (const [i, d] of l.entries()) try {
      lavora(`Oscuro ${i + 1} di ${l.length}: ${esc(d.n)}`); const segni = Array.from({ length: d.p }, () => []);
      for (const z of g) if (z.si) for (const x of z.l) if (x.d === d) { const gr = nuovoGruppo(); for (const r of x.r) segni[x.pag].push({ r, txt: z.txt, tipo: z.tipo, g: gr }); }
      const { r, nuovo, segreti } = await nuovaCopia(d, segni); fatti.push(nuovo);
      for (const x of r.restano) resti.push([x.txt, `Ancora in ${nuovo.n}, pagina ${x.pagine.map((p) => p + 1).join(", ")}`]);
      for (const t of segreti) if (piatto(nuovo.n).s.includes(piatto(t).s)) resti.push([t, `È nel nome del documento «${nuovo.n}»: rinominalo prima di inviarlo`]);
    } catch (e) { persi.push([d.n, e.message]); }
    b.disabled = false; const soli = docs.filter((d) => !l.includes(d) && !saltati.some((x) => x[0] === d.n)).map((d) => [d.n, "Niente da oscurare: nessuna copia"]), via = [...saltati, ...persi, ...soli]; nota(fatti.length === 1 ? "1 copia oscurata pronta" : `${fatti.length} copie oscurate pronte`); if (!es.isConnected) return;
    es.innerHTML = `${resti.length ? `<div class="gruppo">Attenzione</div><div class="lastra lista">${righe(resti)}</div>` : ""}${fatti.length ? `<div class="lastra el"><header><h2>Fatto</h2></header>${fatti.map((d) => A.rigaDoc(d)).join("")}</div>` : ""}${via.length ? `<div class="gruppo">Saltati</div><div class="lastra lista">${righe(via)}</div>` : ""}<p class="nota2" style="margin-top:12px">Apri ogni copia e sfoglia le pagine prima di inviarla. Per scoprire qualcosa: menu del documento, «Ripristina parti oscurate».</p>`; es.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}
function cercaDati() {
  apri("Dati sensibili", `<p class="nota2">Cerca in tutte le pagine. Poi decidi tu cosa oscurare.</p>${tipiDati()}<button class="pieno grande" id="sqok">Cerca</button><div id="sris"></div>`, (f) => {
    legaTipi(f); $("#sqok").onclick = () => { const dati = tipiAccesi(f); dati.length ? cerca({ dati }) : nota("Accendine almeno uno"); };
  });
}
async function cerca(cosa) {
  const s = S, out = $("#sris"); out.innerHTML = '<p class="nota2" style="margin-top:14px"><span class="attesa"></span>Cerco</p>';
  try {
    const r = await chiedi("pdf", "segnaCerca", [await AR.leggiFile(s.d.id), cosa]); if (S !== s || !out.isConnected) return;
    const gruppi = new Map(); for (const x of r.trovati) { const k = x.tipo + "|" + x.txt.replace(/\s/g, "").toLowerCase(), g = gruppi.get(k) || gruppi.set(k, { tipo: x.tipo, txt: x.txt, l: [], si: true }).get(k); g.l.push(x); }
    const ordine = GRUPPI.flatMap((x) => x[1]), g = [...gruppi.values()].sort((a, b) => ordine.indexOf(a.tipo) - ordine.indexOf(b.tipo)), n = r.senzaTesto.length;
    out.innerHTML = (n ? `<p class="nota2" style="margin-top:14px"><b>${n === 1 ? "1 pagina non ha" : n + " pagine non hanno"} testo letto</b>: lì la ricerca non vede niente.</p><button class="lastra grande" id="sleggi">Leggi il testo adesso</button>` : "")
      + (g.length ? `<div class="lastra lista" style="margin-top:14px">${g.map((z, i) => `<button class="voce" role="checkbox" data-g="${i}" aria-checked="true" aria-pressed="true"><div><b>${esc(z.txt)}</b><small>${z.tipo === "Parola" ? "" : z.tipo + ", "}${z.l.length === 1 ? "1 volta" : z.l.length + " volte"}, pagina ${[...new Set(z.l.map((x) => x.pag + 1))].join(", ")}</small></div><span class="tic">${u("ok")}</span></button>`).join("")}</div><button class="pieno grande" id="ssegna">Segna</button>` : '<p class="nota2" style="margin-top:14px">Non ho trovato niente. Se lo vedi sulla pagina, coprilo col riquadro o col pennarello.</p>');
    if (cosa.dati) out.scrollIntoView({ behavior: "smooth", block: "start" }); // l'elenco dei tipi è lungo: si va ai risultati
    out.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => { const z = g[+b.dataset.g]; z.si = !z.si; b.setAttribute("aria-checked", z.si); b.setAttribute("aria-pressed", z.si); }));
    if ($("#sleggi")) $("#sleggi").onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { await A.leggiTesto(s.d, "leggero", (l) => (b.textContent = `Leggo la pagina ${l.i + 1} di ${l.n}`)); if (S === s && out.isConnected) cerca(cosa); } catch (x) { nota("Lettura non riuscita: " + x.message); b.disabled = false; } };
    if ($("#ssegna")) $("#ssegna").onclick = () => {
      const nuovi = g.filter((z) => z.si).flatMap((z) => z.l.flatMap((x) => { const gr = nuovoGruppo(); return x.r.map((q) => ({ pag: x.pag, r: q, txt: z.txt, tipo: z.tipo, g: gr })); }))
        .filter((x) => !s.segni[x.pag].some((o) => o.r && o.txt === x.txt && Math.abs(o.r[0] - x.r[0]) < 1 && Math.abs(o.r[1] - x.r[1]) < 1));
      chiudi(); if (!nuovi.length) return nota("Erano già segnati");
      cambia(() => { for (const { pag, ...o } of nuovi) s.segni[pag].push({ ...o, id: ++serie }); });
      const primo = Math.min(...nuovi.map((x) => x.pag)); if (primo !== s.pag) pagina(primo); nota(nuovi.length === 1 ? "1 segno aggiunto: controllalo" : `${nuovi.length} segni aggiunti: controllali`);
    };
  } catch (e) { if (out.isConnected) out.innerHTML = `<p class="nota2">Non riuscito: ${esc(e.message)}</p>`; }
}

/* ---- attrezzi ---- */
function attrezzi() {
  $("#satt").innerHTML = ATTREZZI[S.modo].map(([k, i, n]) => `<button data-u="${k}" aria-pressed="${k === S.usa}">${u(i)}<span>${n}</span></button>`).join("");
  $$("#satt button").forEach((b) => (b.onclick = () => {
    const k = b.dataset.u; if (k === "parola") return cercaParola(); if (k === "dati") return cercaDati();
    S.usa = k; S.sel = null; if (S.modo === "annota") mem.set("segna", k); $$("#satt button").forEach((x) => x.setAttribute("aria-pressed", x === b)); disegna(); opzioni();
  }));
}
function opzioni() {
  if (E) return; const o = $("#sopz"), k = S.usa, sel = S.segni[S.pag].find((z) => z.id === S.sel), aiuto = (t) => `<p>${t}</p>`, lista = (t) => (t === "evid" ? CHIARI : VIVI);
  const misura = (max, min) => `<label class="misura"><b>Spessore</b><input type="range" min="${min}" max="${max}" value="${S.s[k]}" aria-label="Spessore"><em>${S.s[k]}</em></label>`;
  if (sel) {
    const scrive = sel.t === "testo" || sel.t === "nota"; o.innerHTML = `${sel.c && !scrive ? tinte(lista(sel.t), sel.c) : ""}<div class="segm">${scrive ? '<button id="smod">Modifica</button>' : ""}<button id="svia">${S.modo === "oscura" ? "Ripristina" : "Elimina"}</button></div>`;
    if (sel.c && !scrive) legaTinte(o, lista(sel.t), (c, vivo) => { if (!vivo) cambia((l) => { const z = l.find((q) => q.id === sel.id); if (z) { z.c = c; delete z.k; } }); });
    $("#svia").onclick = () => cambia(() => { S.segni[S.pag] = S.segni[S.pag].filter((z) => z.id !== S.sel); S.sel = null; }); if (scrive) $("#smod").onclick = () => scrivi(sel.t, sel.r, sel); return;
  }
  if (k === "evid" || k === "sott" || k === "barra") o.innerHTML = tinte(lista(k), S.col[k]);
  else if (k === "disegno") o.innerHTML = tinte(VIVI, S.col.disegno) + misura(24, 1);
  else if (S.modo === "oscura") { o.innerHTML = (k === "penna" ? misura(48, 4) : aiuto("Trascina per coprire. Tocca il nero per ripristinare.")) + `<button id="sscopri" class="lastra"${S.segni.some((l) => l.length) ? "" : " hidden"}>${u("undo")}Ripristina tutto</button>`; $("#sscopri").onclick = () => { cambia(() => { S.segni = S.segni.map(() => []); }); nota("Ripristinato tutto"); }; }
  else o.innerHTML = aiuto(k === "testo" ? "Tocca dove vuoi scrivere. Un testo già messo si sposta trascinandolo." : "Tocca il punto a cui agganciare la nota.");
  legaTinte(o, lista(k), (c, vivo) => { S.col[k] = c; mem.set("tinte", S.col); if (!vivo) opzioni(); });
  const r = o.querySelector("input[type=range]"); if (r) r.oninput = () => { S.s[k] = +r.value; r.nextElementSibling.textContent = r.value; mem.set("spessori", S.s); };
}

/* ---- salvare ---- */
/** Quello che è cambiato rispetto al file: annotazioni da togliere (per nome) e da scrivere. */
function differenze(s) {
  const out = {};
  s.segni.forEach((l, i) => { const togli = [...s.orig[i]], metti = []; for (const o of l) { const j = o.k ? togli.indexOf(o.k) : -1; if (j >= 0) togli.splice(j, 1); else { const { id, k, ...z } = o; metti.push(z); } } if (togli.length || metti.length) out[i] = { togli, metti }; });
  return out;
}
async function salva(s) {
  const cambi = differenze(s); if (!Object.keys(cambi).length) return AR.salvaVario(chiave("annota", s.d));
  nota("Salvo");
  const scrivi = async () => chiedi("pdf", "segnaSalva", [await AR.leggiFile(s.d.id), cambi]);
  if (s.fermo) { const f = await scrivi(), n = await A.aggiungiPdf(`${s.d.n} (annotato)`, f.blob, { c: s.d.c }); await AR.salvaVario(chiave("annota", s.d)); return nota(`Il PDF è firmato o ha limiti di modifica: ho salvato una copia, "${n.n}"`); }
  await AR.inFila(s.d.id, async () => { const f = await scrivi(); await A.sostituisci(s.d, f.blob); await AR.salvaVario(chiave("annota", s.d)); });
  OCR.aggiunte(s.d);
  nota("Salvato");
}
ui.esce.segna = () => {
  if (E) { S.chiude = true; chiudiTesto(); } const s = S; S = null; ++giro; dita.clear(); az = pizzico = null;
  const poi = () => chiedi("pdf", "segnaChiudi").catch(() => {});
  if (!s || s.modo !== "annota" || s.fatto) return poi();
  salva(s).catch((e) => nota("Non salvato: " + e.message + ". Le modifiche ti aspettano se riapri Annota")).finally(() => { if (!S) poi(); });
};
/** La lettura del testo ha riscritto il file mentre era aperto: ricarico le parole. */
export async function riletto(d) { const s = S; if (!s || s.d !== d) return; await chiedi("pdf", "segnaApri", [await AR.leggiFile(d.id)]); if (S !== s) return; s.parole = {}; s.parole[s.pag] = await chiedi("pdf", "segnaParole", [s.pag]); }

function crea() {
  const s = S, l = s.segni.map((x, i) => [i, x]).filter(([, x]) => x.length), n = l.reduce((a, [, x]) => a + x.length, 0); if (!n) { if (s.per) { ui.indietro(); A.apriDoc(s.d); } return; }
  apri(s.per ? "Aggiornare la copia?" : "Creare la copia?", `<p class="nota2">${n === 1 ? "1 segno" : n + " segni"} in ${l.length === 1 ? "1 pagina" : l.length + " pagine"}. Le pagine toccate diventano immagini: il nero non si toglie più e il loro testo si rilegge da capo.</p><p class="nota2">Nella copia non ci sono titolo, autore, segnalibri, allegati e collegamenti. L'originale resta com'è, con tutti i dati.</p><button class="pieno grande" id="screa">${s.per ? "Aggiorna la copia" : "Crea la copia"}</button>`, () => {
    $("#screa").onclick = async () => {
      chiudi(); const b = $("#sfatto"); b.disabled = true; b.textContent = "Oscuro le pagine";
      try {
        let nuovo = s.per && A.docs.includes(s.per) ? s.per : null, r, segreti;
        if (nuovo) { const segni = Object.fromEntries(l.map(([i, x]) => [i, x.map((o) => (o.r ? { r: o.r } : { l: o.l, s: o.s }))])); segreti = [...new Set(s.segni.flat().map((o) => o.txt).filter(Boolean))]; r = await chiedi("pdf", "segnaOscura", [await AR.leggiFile(s.d.id), segni, segreti]); await AR.inFila(nuovo.id, async () => { OCR.dimentica(nuovo.id); await AR.salvaVario("o:" + nuovo.id); nuovo.p = r.pagine; await A.sostituisci(nuovo, r.blob); }); await AR.salvaVario("m:" + nuovo.id, { da: s.d.id, segni: s.segni }); OCR.controlla(); }
        else ({ r, nuovo, segreti } = await nuovaCopia(s.d, s.segni));
        await AR.salvaVario(chiave("oscura", s.per || s.d)); if (S !== s) return nota("Copia oscurata salvata: " + nuovo.n);
        s.fatto = 1; ui.indietro(); A.apriDoc(nuovo); esito(r, segreti, nuovo);
      } catch (e) { b.disabled = false; disegna(); apri("Copia non creata", `<p class="nota2">${esc(e.message)}.</p>`); }
    };
  });
}
function esito(r, segreti, nuovo) {
  const nome = segreti.filter((t) => piatto(nuovo.n).s.includes(piatto(t).s));
  apri("Copia pronta", (r.restano.length ? `<p class="nota2"><b>Attenzione, compare ancora nella copia:</b></p><div class="lastra lista">${r.restano.map((x) => `<div class="voce"><div><b>${esc(x.txt)}</b><small>Pagina ${x.pagine.map((i) => i + 1).join(", ")}</small></div></div>`).join("")}</div>` : "")
    + (nome.length ? `<p class="nota2"><b>Il nome del documento contiene ${nome.map(esc).join(", ")}</b>: rinominalo prima di inviarlo.</p>` : "")
    + (r.noteTolte ? `<p class="nota2">${r.noteTolte === 1 ? "Ho tolto 1 nota" : `Ho tolto ${r.noteTolte} note`} che stava su una pagina oscurata o conteneva un dato cercato.</p>` : "")
    + '<p class="nota2">Prima di inviarla sfoglia le pagine: la ricerca può non vedere scritte a mano, loghi, codici a barre o lettere lette male.</p><p class="nota2">Hai coperto troppo? In questa app: Strumenti del documento, «Ripristina parti oscurate».</p><button class="pieno grande" data-chiudi>Ho capito</button>');
}

export function avviaSegna() {
  const b = $("#sbanco"); b.addEventListener("pointerdown", giu); b.addEventListener("pointermove", intanto); b.addEventListener("pointerup", su); b.addEventListener("pointercancel", su);
  $("#sprima").onclick = () => S && S.pag > 0 && pagina(S.pag - 1); $("#sdopo").onclick = () => S && S.pag < S.b.length - 1 && pagina(S.pag + 1);
  $("#sindietro").onclick = torna("prima", "dopo"); $("#savanti").onclick = torna("dopo", "prima");
  tieniTastiera($("#sopz"));
  $("#stok").onclick = () => chiudiTesto(); $("#stvia").onclick = () => chiudiTesto(true); for (const q of ["#stok", "#stvia"]) $(q).onpointerdown = (e) => e.preventDefault();
  new ResizeObserver(() => { if (!S || !S.b) return; E ? crescere() : S.z === 1 && adatta(); }).observe(b); b.addEventListener("scroll", () => (b.scrollTop = b.scrollLeft = 0));
  $("#sfatto").onclick = () => S && (S.modo === "annota" ? ui.indietro() : crea());
}
