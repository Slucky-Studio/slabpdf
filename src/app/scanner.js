// Fotocamera e revisione. Le pagine non salvate restano in una bozza: se iOS chiude l'app non si perdono.
import { $, $$, ui, apri, chiudi, nota, chiedi1, u, mem, centraIn } from "./ui.js";
import { sposta } from "./gesti.js";
import { legaExtra, disegnaFirme, disegnaNere, apriOscura } from "./extra.js"; import { zoomabile } from "./zoom.js";
import { chiedi, spegni } from "./motori.js";
import { leggiVario, salvaVario, chiaviVarie } from "./archivio.js"; import { diverso, ricorda } from "../lib/foglio.js";
import { Lungo } from "./lungo.js"; import { lunga, scala } from "../lib/misure.js";
const FI = [["Per la stampa", "stampa"], ["Alto contrasto", "contrasto"], ["Colore", "colore"], ["Originale", "orig"], ["Grigi", "grigi"], ["Bianco e nero", "bn"]];
let pagine = [], ora = 0, filtro = "stampa", auto = true, flusso, vivo = 0, occupato = false, archivia, sost = null, coda = Promise.resolve(), modo = "Auto";
const pronte = () => pagine.filter((p) => !p.attesa);
/* Bozza: ogni immagine si scrive una volta sola, a parte; l'elenco delle pagine la richiama. Così salvare non rallenta con tante pagine. */
const scritte = new WeakMap(); let filaB = Promise.resolve(), nB = 0;
async function riponi(v) {
  if (v instanceof Blob) { let k = scritte.get(v); if (!k) { k = `z:${Date.now().toString(36)}-${++nB}`; await salvaVario(k, v); scritte.set(v, k); } return { $z: k }; }
  if (Array.isArray(v)) { const o = []; for (const x of v) o.push(await riponi(x)); return o; }
  if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = await riponi(v[k]); return o; }
  return v;
}
async function riprendi(v) {
  if (!v || typeof v !== "object" || v instanceof Blob) return v; if (Array.isArray(v)) return Promise.all(v.map(riprendi));
  if (v.$z) { const b = await leggiVario(v.$z); if (!b) throw new Error("manca un'immagine"); scritte.set(b, v.$z); return b; }
  const o = {}; for (const k of Object.keys(v)) o[k] = await riprendi(v[k]); return o;
}
const bozza = () => (filaB = filaB.then(async () => { const l = pronte(); await salvaVario("bozza", l.length ? await riponi(l) : undefined); }).catch(() => nota("Attenzione: la bozza non si salva, spazio finito")));
/** Via le immagini che nessuna pagina usa più. Mai mentre si lavora: «Annulla» potrebbe volerle ancora. */
const sfoltisci = () => (filaB = filaB.then(async () => { const usate = JSON.stringify((await leggiVario("bozza")) || []); for (const k of await chiaviVarie("z:")) if (!usate.includes(`"${k}"`)) await salvaVario(k, undefined); }).catch(() => {}));
async function ritrova() { const l = (await leggiVario("bozza").catch(() => 0)) || [], out = []; for (const p of l) try { out.push(await riprendi(p)); } catch {} return out; }
/* ---- fotocamera ---- */
function conta() { if (modo === "Lungo") return Lungo.mostra(); const n = pagine.length; $("#npag").textContent = n; const b = n && miniatura(pagine[n - 1]); if (b && b !== inPila) { inPila = b; const i = $("#pila img"); URL.revokeObjectURL(i.src); i.src = URL.createObjectURL(b); } $("#pila").style.visibility = n && inPila ? "" : "hidden"; if (!n) inPila = null; }
let inPila;
/** La miniatura col filtro, se è ancora quella giusta. */
const vista = (p) => (p.vista && p.vista.di === p.filtro && !p.giro && !p.firme?.length ? p.vista.b : null), miniatura = (p) => vista(p) || p.blob;
const avviso = (t) => ($("#avv").textContent = t);
async function apriCam() {
  const io = ++vivo; conta(); avviso("Apro la fotocamera"); $("#quad").setAttribute("points", ""); $("#torcia").setAttribute("aria-pressed", false); $("#scatto").disabled = true;
  for (const m of ["img", "scatto"]) chiedi(m, "pronto").catch(() => {}); // i motori si scaldano mentre la fotocamera si apre
  try {
    const f = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 4032 }, height: { ideal: 3024 } } });
    if (io !== vivo) return f.getTracks().forEach((t) => t.stop());
    flusso = f; const v = $("#video"); v.srcObject = f; await v.play(); $("#scatto").disabled = false; $("#torcia").disabled = !f.getVideoTracks()[0].getCapabilities?.().torch;
    modo === "Lungo" && Lungo.mostra(); segui(io, v).catch((e) => { if (io === vivo) avviso("Ricerca del foglio ferma: scatta tu. " + e.message); });
  } catch (e) { if (io === vivo) avviso(e.name === "NotAllowedError" ? "Permesso negato. Consenti la fotocamera nelle impostazioni di Safari." : "La fotocamera non si apre. Usa Importa e scegli una foto."); }
}
function chiudiCam() { vivo++; flusso?.getTracks().forEach((t) => t.stop()); flusso = null; $("#video").srcObject = null; }
// Anteprima e scatto leggono il video nello stesso modo: quello che vedi è quello che viene preso.
const tele = {};
function fotogramma(v, lato) {
  const k = lato ? lato / Math.max(v.videoWidth, v.videoHeight) : 1, w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k), c = lato ? (tele.p ||= document.createElement("canvas")) : document.createElement("canvas");
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } c.getContext("2d").drawImage(v, 0, 0, w, h); return c;
}
/** L'immagine per i motori. A memoria quasi piena Safari può restituire «niente» invece di un'immagine: allora si passano i pixel. */
async function pixel(c) {
  const b = await createImageBitmap(c).catch(() => null); if (b) return b;
  const d = c.getContext("2d")?.getImageData(0, 0, c.width, c.height); if (!d) throw new Error("memoria piena"); return d;
}
const libera = (...t) => t.forEach((c) => c && (c.width = c.height = 0)); // Safari restituisce la memoria delle tele solo così
/** Un fotogramma tutto a zero non è buio (il buio ha sempre un po' di rumore): la fotocamera o la memoria si sono bloccate. */
function vuoto(c) {
  const t = (tele.v ||= Object.assign(document.createElement("canvas"), { width: 16, height: 16 })), x = t.getContext("2d", { willReadFrequently: true });
  try { x.clearRect(0, 0, 16, 16); x.drawImage(c, 0, 0, 16, 16); return !x.getImageData(0, 0, 16, 16).data.some((v, i) => i % 4 < 3 && v > 0); } catch { return true; }
}
let riaperta = -1e9;
/** Chiude e riapre la fotocamera da sola: prima toccava chiudere l'app. */
function riapri() {
  if (ui.qui !== "cam" || performance.now() - riaperta < 8000) return false; riaperta = performance.now();
  libera(tele.p, tele.v); tele.p = tele.v = null; scorda(); chiudiCam(); apriCam(); return true;
}
let visto = null; // ultimo rettangolo mostrato, in frazioni 0..1
const SICURO = 0.8, QUASI = 0.62;
let presa1 = null, incorso = 0; // ultimo foglio preso in automatico; scatti ancora in lavorazione
async function segui(io, v) {
  let prec, segno, fermo = 0, perso = 0, guasti = 0, neri = 0; visto = null; presa1?.m.uscito(); avviso("Preparo la ricerca del foglio");
  while (io === vivo) {
    if (modo === "Lungo") { visto = prec = null; $("#quad").setAttribute("points", ""); Lungo.avviso(); }
    else if (v.videoWidth && !occupato) {
      let c, w, h, diag, r;
      if (flusso?.getVideoTracks()[0]?.readyState === "ended" && riapri()) return;
      // un fotogramma andato male (memoria piena, motore caduto) non deve fermare la ricerca
      try { c = fotogramma(v, 480); w = c.width; h = c.height; diag = Math.hypot(w, h); const b = await pixel(c); r = await chiedi("img", "bordi", [b, prec], [b.data ? b.data.buffer : b]); guasti = 0; neri = vuoto(c) ? neri + 1 : 0; if (neri > 15 && riapri()) return; }
      catch (e) { if (io !== vivo) return; console.warn("ricerca del foglio", e); visto = prec = segno = null; $("#quad").setAttribute("points", ""); scorda(); if (++guasti % 3 === 0) spegni("img"); if (guasti === 6 && riapri()) return; avviso(guasti < 6 ? "Cerco il foglio" : "Faccio fatica a cercare il foglio: puoi scattare col pulsante"); await new Promise((k) => setTimeout(k, Math.min(1500, 200 * guasti))); continue; }
      if (io !== vivo) return; if (occupato || modo === "Lungo") continue; const q = $("#quad"); $("#contorno").setAttribute("viewBox", `0 0 ${w} ${h}`);
      if (r.punti && r.forza > 0.45) {
        const mossa = (a) => (a ? Math.max(...a.map((p, i) => Math.hypot(p.x - r.punti[i].x, p.y - r.punti[i].y))) / diag : 1), m = mossa(prec), sicuro = r.forza >= SICURO, ferma = segno && diverso(segno, r.segno) < 0.5; perso = 0; segno = r.segno;
        const mostra = prec && m < 0.03 ? r.punti.map((p, i) => ({ x: p.x * 0.6 + prec[i].x * 0.4, y: p.y * 0.6 + prec[i].y * 0.4 })) : r.punti; // toglie il tremolio
        if (m > 0.02 || !ferma || r.forza < QUASI) fermo = performance.now(); prec = mostra;
        q.setAttribute("points", mostra.map((p) => `${p.x},${p.y}`).join(" ")); q.classList.toggle("incerto", !sicuro); visto = { t: performance.now(), p: mostra.map((p) => ({ x: p.x / w, y: p.y / h })), segno: r.segno, px: mostra };
        // È un foglio nuovo? Conta quello che c'è scritto, non dove sta: di solito il prossimo finisce nello stesso punto.
        if (presa1 && mossa(presa1.p) > 0.2) presa1.m.uscito();
        const nuovo = !presa1 || presa1.m.nuovo(r.segno), attesa = sicuro ? 420 : 1000;
        if (r.forza < QUASI) avviso("Bordi poco chiari: più luce o sfondo più scuro");
        else if (auto && nuovo) { avviso("Foglio trovato, tieni fermo"); if (performance.now() - fermo > attesa && incorso < 3) { await scatta(); fermo = performance.now(); } }
        else avviso(auto ? "Presa. Cambia foglio per la prossima" : "Foglio trovato, scatta quando vuoi");
      } else if (++perso > 3) { prec = visto = segno = null; q.setAttribute("points", ""); presa1?.m.uscito(); avviso("Inquadra tutto il foglio"); }
    }
    await new Promise((r) => setTimeout(r, 12));
  }
}
/** Il foglio appena preso si stacca dall'anteprima e vola nella pila in basso a sinistra. */
function volo(m, guida) {
  const cam = $("#cam").getBoundingClientRect(), v = $("#video").getBoundingClientRect(), pila = $("#pila").getBoundingClientRect(), k = Math.min(v.width / m.width, v.height / m.height);
  const p = guida || [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], lim = (z) => Math.min(1, Math.max(0, z)), xs = p.map((q) => lim(q.x)), ys = p.map((q) => lim(q.y));
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y; if (!w || !h || !pila.width || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("canvas"); c.className = "volo"; c.width = w * m.width; c.height = h * m.height; c.getContext("2d").drawImage(m, x * m.width, y * m.height, c.width, c.height, 0, 0, c.width, c.height);
  const l = v.left - cam.left + (v.width - m.width * k) / 2 + x * m.width * k, t = v.top - cam.top + (v.height - m.height * k) / 2 + y * m.height * k, lw = c.width * k, lh = c.height * k;
  Object.assign(c.style, { left: l + "px", top: t + "px", width: lw + "px", height: lh + "px", clipPath: `polygon(${p.map((q) => `${((lim(q.x) - x) / w) * 100}% ${((lim(q.y) - y) / h) * 100}%`).join(",")})` });
  $("#cam").append(c);
  const dx = pila.left - cam.left + pila.width / 2 - (l + lw / 2), dy = pila.top - cam.top + pila.height / 2 - (t + lh / 2), fine = Math.min(pila.width / lw, pila.height / lh);
  const a = c.animate([{ transform: "none", opacity: 1 }, { transform: "scale(1.04)", opacity: 1, offset: 0.18 }, { transform: `translate(${dx}px,${dy}px) scale(${fine})`, opacity: 0.85 }], { duration: 480, easing: "cubic-bezier(.45,0,.2,1)", fill: "forwards" });
  a.onfinish = () => { c.remove(); libera(c); $("#pila").animate([{ transform: "scale(1.22)" }, { transform: "none" }], { duration: 220, easing: "ease-out" }); };
}
// Lo scatto dura un attimo: foglio ritagliato e filtrato da una copia piccola, mentre la pagina vera si fa in un altro motore.
// Intanto la fotocamera continua a cercare il foglio successivo.
async function scatta() {
  const v = $("#video"); if (occupato || !v.videoWidth) return; occupato = true; const guida = visto && performance.now() - visto.t < 700 ? visto.p : null, vecchia = sost; sost = null; presa1 = guida && { m: ricorda(visto.segno), p: visto.px };
  const p = { attesa: true, blob: null, filtro: vecchia?.filtro || filtro, forza: 50, giro: 0 }; let fine; coda = Promise.all([coda, new Promise((k) => (fine = k))]); incorso++;
  const rivedi = () => { conta(); if (ui.qui === "rev" && pagine[ora] === p) mostra(); };
  let c, m;
  try {
    while (incorso > 4) await new Promise((k) => setTimeout(k, 60)); // la foto intera pesa: al massimo quattro in memoria
    c = fotogramma(v); if (vuoto(c)) throw new Error("la fotocamera non ha dato l'immagine"); const k = Math.min(1, 1000 / Math.max(c.width, c.height)); m = document.createElement("canvas"); m.width = c.width * k; m.height = c.height * k; m.getContext("2d").drawImage(c, 0, 0, m.width, m.height);
    $("#lampo2").animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 260 });
    const dove = pagine.indexOf(vecchia); if (dove >= 0) { pagine[dove] = p; ora = dove; } else { pagine.push(p); ora = pagine.length - 1; }
    conta(); if (dove < 0) volo(m, guida);
    const [b, mb] = await Promise.all([createImageBitmap(c), createImageBitmap(m)]);
    if (!b || !mb) throw new Error("memoria piena, riprova fra un attimo");
    const piccola = chiedi("img", "anteprima", [mb, guida, p.filtro], [mb]).then((r) => { if (p.attesa) { p.vista = { b: r.vista, di: p.filtro }; rivedi(); } }).catch(() => {});
    chiedi("scatto", "prendi", [b, guida, p.filtro], [b]).then((r) => {
      Object.assign(p, { blob: r.blob, orig: r.orig, punti: r.punti, vista: { b: r.vista, di: p.filtro } }); delete p.attesa; bozza();
      if (!r.trovato) nota("Foglio non trovato: ho tenuto la foto intera. Sistema i bordi nella revisione");
    }).catch((e) => { via(e); }).finally(() => { incorso--; fine(); rivedi(); });
    if (dove >= 0) { await piccola; ui.vai("rev"); }
  } catch (e) { incorso--; fine(); via(e); conta(); }
  finally { libera(c, m); occupato = false; }
  function via(e) { const i = pagine.indexOf(p); if (i >= 0) { if (vecchia) pagine[i] = vecchia; else pagine.splice(i, 1); } presa1 = null; nota(riapri() ? "Scatto non riuscito: riapro la fotocamera, rifallo" : "Scatto non riuscito, rifallo" + (e instanceof DOMException ? "" : ": " + e.message)); if (ui.qui === "rev") mostra(); }
}
async function aggiungi(b, guida) { const r = await chiedi("img", "prendi", [b, guida, filtro], [b]); pagine.push({ blob: r.blob, orig: r.orig, punti: r.punti, vista: { b: r.vista, di: filtro }, filtro, forza: 50, giro: 0 }); await bozza(); return r.trovato; }
/** Foto scelte dalla libreria: stesso percorso di uno scatto. */
export async function importaFoto(file) {
  let n = 0, no = 0; nota("Preparo le foto");
  for (const f of file) { try { if (!(await aggiungi(await createImageBitmap(f)))) no++; n++; } catch { nota(`${f.name}: non riesco ad aprirla`); } }
  if (!n) return; ora = pagine.length - n; ui.vai("rev"); if (no) nota(no === 1 ? "In una foto non ho trovato il foglio: sistema i bordi a mano" : `In ${no} foto non ho trovato il foglio: sistema i bordi a mano`);
}
/* ---- revisione ---- */
let giroN = 0;
function disegna(c, b, g) { const s = g % 180; c.width = s ? b.height : b.width; c.height = s ? b.width : b.height; const x = c.getContext("2d"); x.translate(c.width / 2, c.height / 2); x.rotate((g * Math.PI) / 180); x.drawImage(b, -b.width / 2, -b.height / 2); }
const applica = async (p, lato) => { const b = await createImageBitmap(p.blob), k = lato ? scala(b.width, b.height, lato) : 1; let d = b; if (k < 1) { d = await createImageBitmap(b, { resizeWidth: Math.round(b.width * k), resizeHeight: Math.round(b.height * k), resizeQuality: "high" }); b.close(); } return (await chiedi("img", "applica", [d, p.filtro, p.forza], [d])).b; };
/** La pagina come verrà salvata: filtro, rotazione e firme. */
async function componi(p, lato, senzaFirme) {
  const b = await applica(p, lato), c = document.createElement("canvas"); disegna(c, b, p.giro); b.close(); disegnaNere(c, p.giro, p.nere);
  if (!senzaFirme) await disegnaFirme(c, p); return c;
}
// Le pagine vicine a quella mostrata si preparano prima: sfogliando compaiono subito.
const preparate = new Map(), nBlob = new WeakMap(); let serieB = 0;
const chiaveDi = (p) => { if (!nBlob.has(p.blob)) nBlob.set(p.blob, ++serieB); return `${nBlob.get(p.blob)}|${p.filtro}|${p.forza}|${p.giro}|${JSON.stringify(p.firme || 0)}|${p.nere?.length || 0}`; };
function prepara(p) {
  const k = chiaveDi(p); let v = preparate.get(p); if (v?.k === k) return v.fatta;
  v?.fatta.then((c) => libera(c), () => {}); v = { k, c: null }; preparate.set(p, v); v.fatta = componi(p, 1800).then((c) => (v.c = c), (e) => { if (preparate.get(p) === v) preparate.delete(p); throw e; }); return v.fatta;
}
const subito = (p) => (p.blob && preparate.get(p)?.k === chiaveDi(p) ? preparate.get(p).c : null);
const scorda = (tieni = []) => { for (const [p, v] of preparate) if (!tieni.includes(p)) { preparate.delete(p); v.fatta.then((c) => libera(c), () => {}); } };
async function vicine(io) {
  const tre = [pagine[ora], pagine[ora + 1], pagine[ora - 1]]; scorda(tre);
  for (const p of tre.slice(1)) { if (io !== giroN) return; if (p && !p.attesa) await prepara(p).catch(() => {}); }
}
async function mostra(vista_) {
  if (!pagine.length) return ui.indietro(); ora = Math.max(0, Math.min(ora, pagine.length - 1)); const p = pagine[ora], io = ++giroN;
  $("#titrev").textContent = `Pagina ${ora + 1} di ${pagine.length}`; $("#fila").hidden = pagine.length < 2; $("#fila").innerHTML = pagine.map((_, i) => `<button data-i="${i}" aria-pressed="${i === ora}" aria-label="Pagina ${i + 1}">${i + 1}</button>`).join("");
  $("#fg").classList.toggle("sfoglia", pagine.length > 1); centraIn($("#fila"), $("#fila [aria-pressed=true]"));
  const alta = !p.attesa && !!p.lunga; $("#formato").hidden = !alta; $("#rev").classList.toggle("lunga", alta); $("#nomeformato").textContent = p.a4 ? "Divisa in fogli A4" : "Una pagina lunga";
  $("#nomefiltro").textContent = FI.find((f) => f[1] === p.filtro)?.[0] || ""; $("#indie").style.visibility = p.storia?.length ? "" : "hidden"; $("#rev").classList.toggle("attende", !!p.attesa);
  $("#rev").scrollLeft = 0;
  try {
    const d = $("#dopo"), metti = (c) => { d.width = c.width; d.height = c.height; d.getContext("2d").drawImage(c, 0, 0); const R = $("#fg").getBoundingClientRect(), k = Math.min(($("#rev").clientWidth - 40) / d.width, R.height / d.height); $("#quadro").style.width = d.width * k + "px"; $("#quadro").style.height = d.height * k + "px"; vista_?.(); };
    const gia = p.attesa ? null : subito(p);
    if (gia) metti(gia);
    else {
      // intanto la miniatura, o la foto così com'è: mai un riquadro vuoto o la pagina di prima
      const cambiata = d.dataset.pagina !== String(ora), provvisoria = p.attesa ? vista(p) : cambiata ? vista(p) || p.blob : null;
      if (provvisoria) { const intera = await createImageBitmap(provvisoria), k = Math.min(1, 900 / Math.max(intera.width, intera.height)), t = document.createElement("canvas"), q = p.giro % 180; t.width = intera.width * k; t.height = intera.height * k; t.getContext("2d").drawImage(intera, 0, 0, t.width, t.height); intera.close(); if (io !== giroN) return; if (p.giro) { const r = document.createElement("canvas"); disegna(r, t, p.giro); metti(r); libera(r); } else metti(t); libera(t); if (p.attesa) d.dataset.pagina = ""; }
      else vista_?.();
      if (p.attesa) return; const c = await prepara(p); if (io !== giroN) return; metti(c);
    }
    d.dataset.pagina = ora; vicine(io);
  } catch (e) { vista_?.(); nota("Non riesco a mostrare la pagina: " + e.message); }
}
let scorso = false; // un dito che ha appena sfogliato non apre l'anteprima
function sfoglia() {
  const fg = $("#fg"), q = $("#quadro"); let x0 = null, y0, dx = 0, t0, va = false;
  const metti = (x, anima) => { q.classList.toggle("scorre", anima); q.style.transform = x ? `translateX(${x}px)` : ""; };
  fg.addEventListener("pointerdown", (e) => { if (pagine.length < 2 || !e.isPrimary) return; x0 = e.clientX; y0 = e.clientY; dx = 0; t0 = performance.now(); va = scorso = false; });
  fg.addEventListener("pointermove", (e) => {
    if (x0 === null || !e.isPrimary) return; dx = e.clientX - x0;
    if (!va) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - y0)) return; va = scorso = true; try { fg.setPointerCapture(e.pointerId); } catch {} }
    const bordo = (dx > 0 && !ora) || (dx < 0 && ora === pagine.length - 1); metti(bordo ? dx / 4 : dx, false);
  });
  const fine = (e) => {
    if (x0 === null) return; x0 = null; if (!va) return; setTimeout(() => (scorso = false), 300);
    const verso = dx < 0 ? 1 : -1, nuova = ora + verso, ok = e.type === "pointerup" && nuova >= 0 && nuova < pagine.length && (Math.abs(dx) > 70 || Math.abs(dx) / (performance.now() - t0) > 0.45);
    if (!ok) return metti(0, true);
    metti(-verso * fg.clientWidth, true); q.style.opacity = 0;
    setTimeout(() => {
      ora = nuova; q.classList.remove("scorre"); metti(verso * 70, false); let entrata = false;
      mostra(() => { if (entrata) return; entrata = true; q.getBoundingClientRect(); metti(0, true); q.style.opacity = ""; });
    }, 90);
  };
  fg.addEventListener("pointerup", fine); fg.addEventListener("pointercancel", fine);
}
/** Toglie una pagina, oppure tutte. Si può sempre annullare. */
function togli(i) {
  const prima = [...pagine], n = pagine.length; if (i === undefined) pagine = []; else pagine.splice(i, 1); bozza(); conta();
  if (pagine.length) mostra(); else { ui.via = []; ui.vai("home"); }
  nota(i === undefined ? (n > 1 ? `${n} pagine eliminate` : "Scansione eliminata") : "Pagina eliminata", () => { pagine = prima; ora = i ?? 0; bozza(); conta(); if (ui.qui === "rev") mostra(); else ui.vai("rev"); });
}
function chiediElimina() {
  const n = pagine.length;
  apri("Elimina", n > 1 ? `<button class="pieno grande rosso" id="si">Solo la pagina ${ora + 1}</button><button class="pieno grande rosso" id="tutte">Tutto</button>` : '<button class="pieno grande rosso" id="si">Elimina la scansione</button>', () => { $("#si").onclick = () => { chiudi(); n > 1 ? togli(ora) : togli(); }; if (n > 1) $("#tutte").onclick = () => { chiudi(); togli(); }; });
}
/** Pagina con parti coperte: anche la foto di partenza diventa questa, così «Bordi» non riporta fuori quello che è nascosto. */
async function oscura(p, blob, nuove) { await cambia(p, blob); p.nere = [...(p.nere || []), ...nuove]; p.orig = blob; delete p.punti; delete p.vista; await bozza(); }
/** Ogni ritocco della pagina si può annullare con la freccia in alto. */
async function cambia(p, blob) { p.storia = [...(p.storia || []), p.blob].slice(-6); p.storiaN = [...(p.storiaN || []), { nere: p.nere || null, orig: p.orig || null, punti: p.punti || null }].slice(-6); p.blob = blob; delete p.vista; await bozza(); conta(); }
async function lavora(id, motore, op, avviso_, fatto) {
  const p = pagine[ora], prima = p.blob; if ($("#rev").classList.contains("attende")) return; $("#rev").classList.add("attende"); nota(avviso_);
  try { const m = await createImageBitmap(prima), r = await chiedi(motore, op, [m], [m]); if (!pagine.includes(p) || p.blob !== prima) return; await cambia(p, r.blob); nota(fatto); }
  catch (e) { nota("Non riuscito: " + e.message); } finally { $("#rev").classList.remove("attende"); if (ui.qui === "rev") mostra(); }
}
const STR = {
  bordi: ["Bordi", "forbici", () => ui.vai("bor")],
  ruota: ["Ruota", "ruota", () => { const p = pagine[ora]; p.giro = (p.giro + 90) % 360; bozza(); mostra(); }],
  elimina: ["Elimina", "cestino", chiediElimina],
  riscatta: ["Rifai foto", "rifoto", () => { if (modo === "Lungo") modoCam("Auto"); sost = pagine[ora]; vaiCam(); }],
  gomma: ["Gomma", "gomma", () => ui.vai("gom")],
  pulisci: ["Pulisci", "pulisci", () => lavora("pulisci", "img", "pulisci", "Pulisco la pagina", "Pagina pulita")],
  firma: ["Firma", "firma", () => ui.vai("posa")],
  oscura: ["Oscura", "oscura", apriOscura],
};
const usa = (k) => { if (!pagine[ora]) return; if (pagine[ora].attesa && k !== "elimina") return nota("Un attimo, sto ancora ritagliando"); STR[k][2](); };
const preferiti = () => { const l = (mem.get("pref") || []).map((k) => (k === "spiana" ? "oscura" : k)).filter((k) => STR[k]); return l.length === 3 ? l : ["bordi", "ruota", "elimina"]; };
const tasto = (k, extra = "") => `<button class="lastra${k === "elimina" ? " pericolo" : ""}" data-s="${k}" ${extra}>${u(STR[k][1])}<span>${STR[k][0]}</span></button>`;
const barraStrumenti = () => ($("#pref").innerHTML = preferiti().map((k) => tasto(k)).join(""));
function altro(scelta) {
  apri(scelta ? "Scegli i 3 preferiti" : "Strumenti", `<p class="nota2">${scelta ? "Toccali nell'ordine in cui li vuoi." : "Per spostare i 3 preferiti tienine premuto uno."}</p><div class="quattro">${Object.keys(STR).map((k) => tasto(k, scelta && scelta.includes(k) ? `aria-pressed="true" data-n="${scelta.indexOf(k) + 1}"` : "")).join("")}</div><button class="${scelta ? "pieno" : "lastra"} grande" id="pre">${scelta ? "Fatto" : "Scegli i preferiti"}</button>`, (f) => {
    f.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { const k = b.dataset.s; if (!scelta) { chiudi(); return usa(k); } const l = scelta.includes(k) ? scelta.filter((z) => z !== k) : [...scelta, k]; if (l.length > 3) return nota("Sono già 3: togline uno"); altro(l); }));
    $("#pre").onclick = () => { if (!scelta) return altro(preferiti()); if (scelta.length !== 3) return nota("Scegline 3"); mem.set("pref", scelta); barraStrumenti(); chiudi(); };
  });
}
function scegliFiltro() {
  const p = pagine[ora]; if (!p) return;
  apri("Filtro", `<div class="segm">${FI.map((f) => `<button data-fi="${f[1]}" aria-pressed="${f[1] === p.filtro}">${f[0]}</button>`).join("")}</div>`, (f) => f.querySelectorAll("[data-fi]").forEach((b) => (b.onclick = () => { p.filtro = filtro = b.dataset.fi; bozza(); chiudi(); mostra(); })));
}
function vaiCam() {
  if (ui.via[ui.via.length - 1] === "cam") return ui.indietro(); // la fotocamera è già sotto
  if (!sost) { ui.via = []; ui.qui = "home"; } ui.vai("cam"); // rifacendo una pagina si torna qui dopo lo scatto
}
/* ---- bordi a mano ---- */
let foto, pt, presa = null, K = 1;
const NOMI = ["in alto a sinistra", "in alto a destra", "in basso a destra", "in basso a sinistra"];
async function apriBordi() {
  const p = pagine[ora]; if (!p || p.attesa) return ui.indietro(); zeroBordi(); const io = ora; pt = (p.punti || [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]).map((q) => ({ ...q }));
  try { const b = await createImageBitmap(p.orig || p.blob); if (ui.qui !== "bor" || io !== ora) return b.close(); foto?.close(); foto = b; } catch (e) { nota("Non riesco ad aprire la foto: " + e.message); return ui.indietro(); }
  const A = $("#area").getBoundingClientRect(), k = Math.min((A.width - 28) / foto.width, (A.height - 28) / foto.height), w = Math.round(foto.width * k), h = Math.round(foto.height * k), c = $("#intera"), r = Math.min(3, devicePixelRatio || 1); K = k;
  $("#tavola").style.width = w + "px"; $("#tavola").style.height = h + "px"; c.width = w * r; c.height = h * r; const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(foto, 0, 0, c.width, c.height); $("#segni").setAttribute("viewBox", `0 0 ${w} ${h}`); segna();
}
const convesso = (p) => { let s = 0; for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4], z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x); if (Math.abs(z) < 0.002 || (s && Math.sign(z) !== s)) return false; s = Math.sign(z); } return true; };
function segna() {
  const w = $("#tavola").clientWidth, h = $("#tavola").clientHeight, P = pt.map((q) => [q.x * w, q.y * h]), poli = P.map((q) => q.join(",")).join(" "), M = P.map((a, i) => { const b = P[(i + 1) % 4]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI]; });
  $("#segni").innerHTML = `<path class="buio" fill-rule="evenodd" d="M0 0H${w}V${h}H0ZM${P.map((q) => q.join(" ")).join("L")}Z"/><polygon points="${poli}"/>` + M.map((m) => `<rect x="-15" y="-4.500" width="30" height="9" rx="4.500" transform="translate(${m[0]} ${m[1]}) rotate(${m[2]})"/>`).join("") + P.map((q, i) => `<circle cx="${q[0]}" cy="${q[1]}" r="12" aria-label="Angolo ${NOMI[i]}"/>`).join("");
}
function lente(q) { // ingrandimento dell'angolo, lontano dal dito
  const c = $("#lente"), L = 260, z = foto && 130 / (2.6 * K), x = c.getContext("2d"), X = q.x * foto.width, Y = q.y * foto.height; c.width = c.height = L; x.fillStyle = "#10161f"; x.fillRect(0, 0, L, L); x.drawImage(foto, X - z / 2, Y - z / 2, z, z, 0, 0, L, L);
  x.strokeStyle = "#3a97f4"; x.lineWidth = 4; x.beginPath(); for (const j of [3, 1]) { const o = pt[(pt.indexOf(q) + j) % 4]; x.moveTo(L / 2, L / 2); const dx = (o.x - q.x) * foto.width, dy = (o.y - q.y) * foto.height, n = Math.hypot(dx, dy) || 1; x.lineTo(L / 2 + (dx / n) * L, L / 2 + (dy / n) * L); } x.stroke();
  c.hidden = false; const T = $("#tavola"), sx = q.x < 0.5; c.style.left = sx ? "auto" : "8px"; c.style.right = sx ? "8px" : "auto"; c.style.top = q.y < 0.5 ? "auto" : "8px"; c.style.bottom = q.y < 0.5 ? "8px" : "auto";
}
let zeroBordi = () => {};
function legaBordi() {
  zeroBordi = zoomabile($("#area"), $("#tavola"), () => { if (presa) { presa.i.forEach((i, k) => (pt[i] = presa.da[k])); presa = null; $("#lente").hidden = true; segna(); } });
  const a = $("#area"), qui = (e) => { const r = $("#tavola").getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, w: r.width, h: r.height }; };
  a.onpointerdown = (e) => {
    if (!foto || presa) return; const m = qui(e), D = (q) => Math.hypot((q.x - m.x) * m.w, (q.y - m.y) * m.h), an = pt.map((q, i) => [D(q), [i]]), la = pt.map((q, i) => { const o = pt[(i + 1) % 4]; return [D({ x: (q.x + o.x) / 2, y: (q.y + o.y) / 2 }) + 6, [i, (i + 1) % 4]]; }), v = [...an, ...la].sort((x, y) => x[0] - y[0])[0]; if (v[0] > 56) return;
    presa = { id: e.pointerId, i: v[1], m, da: v[1].map((i) => ({ ...pt[i] })) }; try { a.setPointerCapture(e.pointerId); } catch {} if (v[1].length === 1) lente(pt[v[1][0]]);
  };
  a.onpointermove = (e) => { if (!presa || e.pointerId !== presa.id) return; const m = qui(e), n = pt.map((q) => ({ ...q })), l = (z) => Math.max(0, Math.min(1, z)); presa.i.forEach((i, k) => (n[i] = { x: l(presa.da[k].x + m.x - presa.m.x), y: l(presa.da[k].y + m.y - presa.m.y) })); if (!convesso(n)) return; pt = n; segna(); if (presa.i.length === 1) lente(pt[presa.i[0]]); };
  a.onpointerup = a.onpointercancel = () => { presa = null; $("#lente").hidden = true; };
  $("#tuttaf").onclick = () => { pt = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]; segna(); };
  $("#ritrova").onclick = async () => { if (!foto) return; const k = Math.min(1, 720 / Math.max(foto.width, foto.height)); try { const b = await createImageBitmap(foto, { resizeWidth: Math.round(foto.width * k), resizeHeight: Math.round(foto.height * k), resizeQuality: "high" }), r = await chiedi("img", "cerca", [b], [b]); if (ui.qui !== "bor") return; if (r.punti) { pt = r.punti; segna(); } else nota("Non trovo il foglio: sposta tu gli angoli"); } catch (e) { nota("Ricerca non riuscita: " + e.message); } };
  $("#fattob").onclick = async (e) => { const b = e.currentTarget, p = pagine[ora], q = pt; if (!p || b.disabled) return; b.disabled = true; b.textContent = "Taglio"; try { const orig = p.orig || p.blob, m = await createImageBitmap(orig), r = await chiedi("img", "ritaglia", [m, q], [m]); Object.assign(p, { blob: r.blob, orig, punti: q }); delete p.vista; await misuraPagina(p); delete p.storia; delete p.storiaN; delete p.nere; delete p.firme; await bozza(); conta(); if (ui.qui === "bor") ui.indietro(); } catch (x) { nota("Taglio non riuscito: " + x.message); } finally { b.disabled = false; b.textContent = "Applica"; } };
}
/** Dopo un taglio o una rotazione dei pixel: la pagina è ancora lunga? */
async function misuraPagina(p) { const b = await createImageBitmap(p.blob); p.lunga = lunga(b.width, b.height) && b.height > b.width; b.close(); }
async function salva(nome) {
  const l = [], fonti = []; ui.vai("rev", 2); apri("Salvo il PDF", '<div class="lastra campo"><b id="avz">Preparo le pagine</b><div class="barraav"><i id="avi" style="transition-duration:.3s"></i></div></div>');
  try {
    await coda;
    for (const [i, p] of pagine.entries()) { $("#avz").textContent = `Pagina ${i + 1} di ${pagine.length}`; const c = await componi(p), inJpeg = (q) => new Promise((k, no) => c.toBlob((z) => (z ? k(z) : no(new Error("memoria finita"))), "image/jpeg", q));
      if (p.a4 && lunga(c.width, c.height) && c.height > c.width) { const b = await createImageBitmap(c), fogli = await chiedi("img", "a4", [b], [b]); l.push(...fogli); fonti.push(...fogli.map((blob) => ({ blob, giro: 0 }))); }
      else { l.push(await inJpeg(p.filtro === "orig" || p.filtro === "colore" ? 0.84 : 0.8));
        // una copia vera: se l'immagine viene dalla bozza, Safari non la rilegge più quando la bozza si cancella
        fonti.push({ blob: new Blob([await p.blob.arrayBuffer()], { type: p.blob.type }), giro: p.giro || 0 }); }
      c.width = c.height = 0; $("#avi").style.width = ((i + 1) / pagine.length) * 100 + "%"; }
    const blob = await chiedi("pdf", "pdfDaFoto", [l, true]); await archivia(nome, blob, fonti); pagine = []; ora = 0; presa1 = null; await bozza(); conta(); spegni("img"); spegni("scatto"); chiudi(); setTimeout(sfoltisci, 20000);
  } catch (e) { chiudi(); nota("Non salvato: " + e.message + ". Le pagine sono ancora qui."); }
}
function modoCam(m) {
  modo = m; auto = m === "Auto"; if (m === "Lungo") sost = null; $$(".modo button").forEach((x) => x.setAttribute("aria-pressed", x.textContent === m));
  Lungo.attivo(m === "Lungo"); if (m !== "Lungo") conta();
}
export async function avviaScanner(f) {
  archivia = f; pagine = await ritrova(); conta(); setTimeout(sfoltisci, 8000);
  const barra = (c) => { document.querySelector("meta[name=theme-color]").content = c; document.documentElement.style.background = document.body.style.background = c; };
  ui.entra.cam = () => { barra("#10161f"); apriCam(); }; // anche l'ora e la batteria stanno sullo scuro della fotocamera
  ui.esce.cam = () => { chiudiCam(); self.__tema(); sost = null; /* chi esce senza scattare non sostituisce più niente */ }; ui.entra.rev = () => mostra(); ui.esce.rev = (verso) => { giroN++; if (!["bor", "big", "gom", "posa"].includes(verso)) scorda(); };
  document.addEventListener("visibilitychange", () => { if (ui.qui !== "cam") return; if (Lungo.unendo()) return; document.hidden ? chiudiCam() : apriCam(); });
  await Lungo.avvia({ video: () => $("#video"), fotogramma, spegni: () => { chiudiCam(); $("#scatto").disabled = $("#torcia").disabled = true; $("#torcia").setAttribute("aria-pressed", false); }, accendi: () => { if (ui.qui === "cam" && !document.hidden) apriCam(); }, aggiungi: async (r) => { pagine.push({ orig: r.orig, blob: r.blob, punti: r.punti, filtro, forza: 50, giro: 0, lunga: lunga(r.w, r.h) }); ora = pagine.length - 1; await misuraPagina(pagine[ora]); await bozza(); modoCam("Auto"); ui.vai("rev"); if (!r.trovato) nota("Ho tenuto tutto, tavolo compreso: ritaglia da Bordi"); } });
  $("#scatto").onclick = () => (modo === "Lungo" ? Lungo.scatta() : scatta()); $("#pila").onclick = () => { if (modo === "Lungo") return Lungo.correggi(); sost = null; ora = pagine.length - 1; ui.vai("rev"); };
  $$(".modo button").forEach((b) => (b.onclick = () => modoCam(b.textContent)));
  $("#torcia").onclick = async (e) => { const b = e.currentTarget, a = b.getAttribute("aria-pressed") !== "true"; try { await flusso.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: a }] }); b.setAttribute("aria-pressed", a); } catch { nota("La torcia non risponde"); } };
  barraStrumenti(); $("#pref").onclick = (e) => { const b = e.target.closest("[data-s]"); if (b) usa(b.dataset.s); };
  sposta($("#pref"), (l) => mem.set("pref", l.map((b) => b.dataset.s)));
  $("#altri").onclick = () => altro(); $("#filtro").onclick = scegliFiltro;
  $("#indie").onclick = () => { const p = pagine[ora]; if (!p?.storia?.length) return; p.blob = p.storia.pop(); Object.assign(p, p.storiaN?.pop()); delete p.vista; bozza(); conta(); mostra(); nota("Annullato"); };
  $("#fila").onclick = (e) => { const b = e.target.closest("button"); if (b) { ora = +b.dataset.i; mostra(); } };
  sfoglia();
  $("#quadro").onclick = () => { if (scorso) return; if (pagine[ora] && !pagine[ora].attesa) ui.vai("big"); };
  ui.entra.bor = apriBordi; ui.esce.bor = () => { foto?.close(); foto = null; }; legaBordi();
  legaExtra({ oscura, pagina: () => pagine[ora], pagine: () => pronte(), ora: () => ora, componi, cambia, salvaBozza: bozza, disegna, applica });
  $("#altra").onclick = () => { sost = null; vaiCam(); };
  $("#formato").onclick = () => { const p = pagine[ora]; if (!p) return; p.a4 = !p.a4; bozza(); mostra(); };
  return pagine.length;
}
export const azioniScanner = {
  filtrocam: () => apri("Filtro per i prossimi scatti", `<div class="segm">${FI.map((f) => `<button data-ff="${f[1]}" aria-pressed="${f[1] === filtro}">${f[0]}</button>`).join("")}</div>`, (f) => f.querySelectorAll("[data-ff]").forEach((b) => (b.onclick = () => { filtro = b.dataset.ff; chiudi(); nota("Filtro: " + b.textContent); }))),
  salva: () => chiedi1("Salva PDF", "Scansione " + new Date().toLocaleDateString("it-IT", { day: "numeric", month: "long" }), "Salva", salva),
  riprendi: () => { ora = 0; ui.vai("rev"); },
  scarta: () => togli(),
};
