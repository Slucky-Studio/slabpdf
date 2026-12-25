// Fotocamera e revisione. Le pagine non salvate restano in una bozza: se iOS chiude l'app non si perdono.
import { $, $$, ui, apri, chiudi, nota, chiedi1, u } from "./ui.js";
import { chiedi, spegni } from "./motori.js";
import { leggiVario, salvaVario } from "./archivio.js";
const FI = [["Alto contrasto", "contrasto"], ["Originale", "orig"], ["Colore", "colore"], ["Grigi", "grigi"], ["Bianco e nero", "bn"], ["Per la stampa", "stampa"]];
let pagine = [], ora = 0, filtro = "contrasto", auto = true, flusso, vivo = 0, occupato = false, archivia;
const bozza = () => salvaVario("bozza", pagine.length ? pagine : undefined).catch(() => nota("Attenzione: la bozza non si salva, spazio finito"));
/* ---- fotocamera ---- */
function conta() { const n = pagine.length; $("#npag").textContent = n; $("#pila").style.visibility = n ? "" : "hidden"; if (n) { const i = $("#pila img"); URL.revokeObjectURL(i.src); i.src = URL.createObjectURL(pagine[n - 1].blob); } }
const avviso = (t) => ($("#avv").textContent = t);
async function apriCam() {
  const io = ++vivo; conta(); avviso("Apro la fotocamera"); $("#quad").setAttribute("points", ""); $("#torcia").setAttribute("aria-pressed", false); $("#scatto").disabled = true;
  try {
    const f = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 4032 }, height: { ideal: 3024 } } });
    if (io !== vivo) return f.getTracks().forEach((t) => t.stop());
    flusso = f; const v = $("#video"); v.srcObject = f; await v.play(); $("#scatto").disabled = false; $("#torcia").disabled = !f.getVideoTracks()[0].getCapabilities?.().torch;
    segui(io, v).catch((e) => { if (io === vivo) avviso("Ricerca del foglio ferma: scatta tu. " + e.message); });
  } catch (e) { if (io === vivo) avviso(e.name === "NotAllowedError" ? "Permesso negato. Consenti la fotocamera nelle impostazioni di Safari." : "La fotocamera non si apre. Usa Importa, poi Foto."); }
}
function chiudiCam() { vivo++; flusso?.getTracks().forEach((t) => t.stop()); flusso = null; $("#video").srcObject = null; }
async function segui(io, v) {
  let prec, fermo = 0, attendi = null, perso = 0; avviso("Preparo la ricerca del foglio");
  while (io === vivo) {
    if (v.videoWidth && !occupato) {
      const k = 480 / Math.max(v.videoWidth, v.videoHeight), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k), b = await createImageBitmap(v, { resizeWidth: w, resizeHeight: h }), r = await chiedi("img", "bordi", [b], [b]);
      if (io !== vivo) return; const q = $("#quad"); $("#contorno").setAttribute("viewBox", `0 0 ${w} ${h}`); q.style.strokeWidth = 2.6;
      if (r.punti) {
        perso = 0; q.setAttribute("points", r.punti.map((p) => `${p.x},${p.y}`).join(" ")); const mossa = (a) => (a ? Math.max(...a.map((p, i) => Math.hypot(p.x - r.punti[i].x, p.y - r.punti[i].y))) : 99);
        if (mossa(prec) > 5) fermo = performance.now(); prec = r.punti;
        if (attendi && mossa(attendi) > 45) attendi = null; // foglio nuovo o spostato
        if (auto && !attendi) { avviso("Foglio trovato, tieni fermo"); if (performance.now() - fermo > 1000) { attendi = r.punti; await scatta(); fermo = performance.now(); } }
        else avviso(attendi ? "Presa. Cambia foglio per la prossima" : "Foglio trovato, scatta quando vuoi");
      } else { prec = null; if (++perso > 4) { q.setAttribute("points", ""); attendi = null; avviso("Inquadra tutto il foglio"); } }
    }
    await new Promise((r) => setTimeout(r, 45));
  }
}
async function scatta() {
  const v = $("#video"); if (occupato || !v.videoWidth) return; occupato = true;
  try { const b = await createImageBitmap(v); $("#lampo2").animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 260 }); await aggiungi(b); conta(); } catch (e) { nota("Scatto non riuscito: " + e.message); } finally { occupato = false; }
}
async function aggiungi(b) { const r = await chiedi("img", "prendi", [b], [b]); pagine.push({ blob: r.blob, filtro, forza: 50, giro: 0 }); await bozza(); return r.trovato; }
/** Foto scelte dalla libreria: stesso percorso di uno scatto. */
export async function importaFoto(file) {
  let n = 0, no = 0; nota("Preparo le foto");
  for (const f of file) { try { if (!(await aggiungi(await createImageBitmap(f)))) no++; n++; } catch { nota(`${f.name}: non riesco ad aprirla`); } }
  if (!n) return; ora = pagine.length - n; ui.vai("rev"); if (no) nota(no === 1 ? "In una foto non ho trovato il foglio: la uso intera" : `In ${no} foto non ho trovato il foglio: le uso intere`);
}
/* ---- revisione ---- */
let giroN = 0, an;
const px = (v) => $("#quadro").style.setProperty("--x", v + "%");
function passa() { cancelAnimationFrame(an); if (matchMedia("(prefers-reduced-motion:reduce)").matches) return px(46); const t0 = performance.now(), p = (t) => { const k = Math.min(1, (t - t0) / 1150); px(108 - 62 * (1 - Math.pow(1 - k, 3))); if (k < 1) an = requestAnimationFrame(p); }; an = requestAnimationFrame(p); }
function disegna(c, b, g) { const s = g % 180; c.width = s ? b.height : b.width; c.height = s ? b.width : b.height; const x = c.getContext("2d"); x.translate(c.width / 2, c.height / 2); x.rotate((g * Math.PI) / 180); x.drawImage(b, -b.width / 2, -b.height / 2); }
const applica = async (p, lato) => { const b = await createImageBitmap(p.blob), k = lato ? Math.min(1, lato / Math.max(b.width, b.height)) : 1; let d = b; if (k < 1) { d = await createImageBitmap(b, { resizeWidth: Math.round(b.width * k), resizeHeight: Math.round(b.height * k), resizeQuality: "high" }); b.close(); } return (await chiedi("img", "applica", [d, p.filtro, p.forza], [d])).b; };
async function mostra(anima = true) {
  if (!pagine.length) return ui.indietro(); ora = Math.max(0, Math.min(ora, pagine.length - 1)); const p = pagine[ora], io = ++giroN;
  $("#titrev").textContent = `Pagina ${ora + 1} di ${pagine.length}`; $("#fila").hidden = pagine.length < 2; $("#fila").innerHTML = pagine.map((_, i) => `<button data-i="${i}" aria-pressed="${i === ora}" aria-label="Pagina ${i + 1}">${i + 1}</button>`).join("");
  $$("#filtri button").forEach((x) => x.setAttribute("aria-pressed", x.dataset.fi === p.filtro)); const hc = p.filtro === "contrasto"; $("#int").dataset.off = !hc; $("#forza").disabled = !hc; $("#forza").value = p.forza; $("#int output").value = p.forza;
  try {
    const b = await createImageBitmap(p.blob), f = await applica(p, 1800); if (io !== giroN) { b.close(); f.close(); return; }
    disegna($("#dopo"), f, p.giro); disegna($("#prima"), b, p.giro); f.close(); b.close();
    const c = $("#dopo"), R = $("#fg").getBoundingClientRect(), k = Math.min(($("#rev").clientWidth - 40) / c.width, R.height / c.height); $("#quadro").style.width = c.width * k + "px"; $("#quadro").style.height = c.height * k + "px"; if (anima) passa();
  } catch (e) { nota("Non riesco a mostrare la pagina: " + e.message); }
}
async function salva(nome) {
  const l = []; ui.vai("rev", 2); apri("Salvo il PDF", '<div class="lastra campo"><b id="avz">Preparo le pagine</b><div class="barraav"><i id="avi" style="transition-duration:.3s"></i></div></div>');
  try {
    for (const [i, p] of pagine.entries()) { $("#avz").textContent = `Pagina ${i + 1} di ${pagine.length}`; const b = await applica(p), c = document.createElement("canvas"); disegna(c, b, p.giro); b.close(); l.push(await new Promise((k, no) => c.toBlob((z) => (z ? k(z) : no(new Error("memoria finita"))), "image/jpeg", p.filtro === "orig" || p.filtro === "colore" ? 0.84 : 0.8))); c.width = c.height = 0; $("#avi").style.width = ((i + 1) / pagine.length) * 100 + "%"; }
    const blob = await chiedi("pdf", "pdfDaFoto", [l, true]); await archivia(nome, blob); pagine = []; ora = 0; await bozza(); conta(); spegni("img"); chiudi();
  } catch (e) { chiudi(); nota("Non salvato: " + e.message + ". Le pagine sono ancora qui."); }
}
export async function avviaScanner(f) {
  archivia = f; pagine = (await leggiVario("bozza").catch(() => 0)) || []; conta();
  ui.entra.cam = apriCam; ui.esce.cam = chiudiCam; ui.entra.rev = () => mostra(); ui.esce.rev = () => { giroN++; };
  document.addEventListener("visibilitychange", () => { if (ui.qui !== "cam") return; document.hidden ? chiudiCam() : apriCam(); });
  $("#scatto").onclick = scatta; $("#pila").onclick = () => { ora = pagine.length - 1; ui.vai("rev"); };
  $$(".modo button").forEach((b) => (b.onclick = () => { auto = b.textContent === "Auto"; $$(".modo button").forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
  $("#torcia").onclick = async (e) => { const b = e.currentTarget, a = b.getAttribute("aria-pressed") !== "true"; try { await flusso.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: a }] }); b.setAttribute("aria-pressed", a); } catch { nota("La torcia non risponde"); } };
  $("#filtri").innerHTML = FI.map((f) => `<button data-fi="${f[1]}">${f[0]}</button>`).join("");
  $("#filtri").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; pagine[ora].filtro = filtro = b.dataset.fi; bozza(); mostra(); };
  $("#forza").oninput = (e) => ($("#int output").value = e.target.value); $("#forza").onchange = (e) => { pagine[ora].forza = +e.target.value; bozza(); mostra(false); };
  $("#fila").onclick = (e) => { const b = e.target.closest("button"); if (b) { ora = +b.dataset.i; mostra(); } };
  $("#gira").onclick = () => { pagine[ora].giro = (pagine[ora].giro + 90) % 360; bozza(); mostra(false); };
  $("#toglip").onclick = () => apri("Eliminare questa pagina?", `<button class="pieno grande" style="background:#d0343a" id="si">Elimina</button>`, () => ($("#si").onclick = () => { pagine.splice(ora, 1); bozza(); conta(); chiudi(); mostra(); }));
  $("#altra").onclick = () => { if (ui.via[ui.via.length - 1] === "cam") ui.indietro(); else { ui.via = []; ui.qui = "home"; ui.vai("cam"); } };
  const q = $("#quadro"), mv = (e) => { if (!e.buttons && e.type !== "pointerdown") return; cancelAnimationFrame(an); const r = q.getBoundingClientRect(); px(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100))); }; q.onpointerdown = (e) => { q.setPointerCapture(e.pointerId); mv(e); }; q.onpointermove = mv;
  return pagine.length;
}
export const azioniScanner = {
  filtrocam: () => apri("Filtro per i prossimi scatti", `<div class="segm">${FI.map((f) => `<button data-ff="${f[1]}" aria-pressed="${f[1] === filtro}">${f[0]}</button>`).join("")}</div>`, (f) => f.querySelectorAll("[data-ff]").forEach((b) => (b.onclick = () => { filtro = b.dataset.ff; chiudi(); nota("Filtro: " + b.textContent); }))),
  salva: () => chiedi1("Salva PDF", "Scansione " + new Date().toLocaleDateString("it-IT", { day: "numeric", month: "long" }), "Salva", salva),
  riprendi: () => { ora = 0; ui.vai("rev"); },
};
