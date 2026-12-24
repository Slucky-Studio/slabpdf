import { Operaio } from "../lib/rpc.js";
import { createWorker, OEM } from "tesseract.js";
import { errori } from "../lib/confronto.js";
const $ = (s) => document.querySelector(s), u = (p) => new URL(p, document.baseURI).href;
const s1 = (ms) => ms < 950 ? Math.round(ms) + " ms" : (ms / 1000).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " s";
const num = (n, d = 0) => n.toLocaleString("it-IT", { maximumFractionDigits: d });
const FILI = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;

/* ---------- memoria dei risultati (sopravvive alla chiusura di Safari) ---------- */
let reg = {}; try { reg = JSON.parse(localStorage.getItem("slab-m0") || "{}"); } catch {}
reg.esiti ||= {};
const salva = () => { try { localStorage.setItem("slab-m0", JSON.stringify(reg)); } catch {} };
const SEGNO = { ok: "✓", no: "✕", att: "!", corso: "…" };
function mostra(lista, id, titolo, stato, testo) {
  let li = document.getElementById("r-" + id);
  if (!li) { li = document.createElement("li"); li.id = "r-" + id; $(lista).append(li); }
  li.className = stato; li.replaceChildren(Object.assign(document.createElement("i"), { textContent: SEGNO[stato] }), Object.assign(document.createElement("b"), { textContent: titolo }), Object.assign(document.createElement("small"), { textContent: testo || "" }));
}
function segna(lista, id, titolo, stato, testo) { reg.esiti[id] = { lista, titolo, stato, testo }; salva(); mostra(lista, id, titolo, stato, testo); }
async function prova(lista, id, titolo, fn) {
  reg.inCorso = { lista, id, titolo }; salva(); mostra(lista, id, titolo, "corso", "in corso");
  try { const [stato, testo] = await fn((t) => { reg.inCorso.passo = t; salva(); mostra(lista, id, titolo, "corso", t); }); segna(lista, id, titolo, stato, testo); }
  catch (e) { segna(lista, id, titolo, "no", "Errore: " + (e?.message || e)); }
  delete reg.inCorso; salva();
}
for (const [id, e] of Object.entries(reg.esiti)) mostra(e.lista, id, e.titolo, e.stato, e.testo);
if (reg.inCorso) {
  const c = reg.inCorso; delete reg.inCorso;
  segna(c.lista, c.id, c.titolo, "no", `Safari ha chiuso o ricaricato la pagina durante la prova${c.passo ? ` (${c.passo})` : ""}`);
  $("#avviso").textContent = `La pagina si è riavviata durante "${c.titolo}". L'ho segnato: puoi continuare con le altre prove.`; $("#avviso").hidden = false;
}

/* ---------- service worker: al primo avvio ricarica una volta ---------- */
const pronto = (async () => {
  if (!("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready;
  if (!self.crossOriginIsolated && !sessionStorage.getItem("slab-ricarica")) { sessionStorage.setItem("slab-ricarica", "1"); location.reload(); await new Promise(() => {}); }
})().catch((e) => { $("#avviso").textContent = "Service worker non attivo: " + e.message; $("#avviso").hidden = false; });

const operai = {};
const immagini = async () => { if (!operai.img) { const o = new Operaio(u("workers/immagini.js")); o.avvio = o.chiedi("carica"); operai.img = o; } operai.img.info = await operai.img.avvio; return operai.img; };
const pdf = async () => { if (!operai.pdf) { const o = new Operaio(u("workers/pdf.js"), { type: "module" }); o.avvio = o.chiedi("carica"); operai.pdf = o; } operai.pdf.info = await operai.pdf.avvio; return operai.pdf; };
const libera = (k) => { operai[k]?.chiudi(); delete operai[k]; };
const campione = async (n) => createImageBitmap(await (await fetch("campioni/" + n)).blob());
const attesa = (async () => (await (await fetch("campioni/testo.json")).json()).join("\n"))(); attesa.catch(() => {});

/* ---------- 1. prove automatiche ---------- */
const serve = (b) => { if (!b) throw new Error("saltata, perché la prova delle immagini non è riuscita"); return b; };
let raddrizzata, pulita; // scansione a colori (per PaddleOCR) e in bianco e nero (per Tesseract, che salta le zone in ombra)
const A = "#elenco";
const PROVE = [
  ["ambiente", "Telefono e browser", async () => {
    const casa = matchMedia("(display-mode: standalone)").matches || navigator.standalone, v = navigator.userAgent.match(/Version\/([\d.]+)/)?.[1] || "?";
    return [self.crossOriginIsolated ? "ok" : "att", `Safari ${v}, ${casa ? "aperta dalla Home" : "aperta nel browser"}, ${navigator.hardwareConcurrency || "?"} core, multi-thread ${self.crossOriginIsolated ? "attivo" : "non attivo"}, WebGPU ${navigator.gpu ? "sì" : "no"}, schermo ${screen.width}×${screen.height}@${devicePixelRatio}`];
  }],
  ["archivio", "Archivio sul telefono", async () => {
    const p = await navigator.storage.persist?.().catch(() => false), q = await navigator.storage.estimate();
    const w = new Worker(URL.createObjectURL(new Blob([`onmessage=async()=>{try{const d=await navigator.storage.getDirectory(),f=await d.getFileHandle("prova.bin",{create:true}),h=await f.createSyncAccessHandle(),b=new Uint8Array(4e6).fill(7);let t=performance.now();for(let i=0;i<16;i++)h.write(b,{at:i*4e6});h.flush();const s=performance.now()-t;t=performance.now();for(let i=0;i<16;i++)h.read(b,{at:i*4e6});const l=performance.now()-t,ok=b[9]===7&&h.getSize()===64e6;h.close();await d.removeEntry("prova.bin");postMessage({ok,s,l})}catch(e){postMessage({er:String(e)})}}`], { type: "text/javascript" })));
    const r = await new Promise((ok, no) => { w.onmessage = (e) => ok(e.data); w.onerror = (e) => no(new Error(e.message || "worker bloccato")); w.postMessage(0); }); w.terminate(); if (r.er) throw new Error(r.er);
    return [r.ok ? "ok" : "no", `Spazio concesso ${num(q.quota / 1e9, 1)} GB, protetto dalla pulizia automatica: ${p ? "sì" : "no"}. 64 MB scritti in ${s1(r.s)}, letti in ${s1(r.l)}`];
  }],
  ["immagini", "Bordi, prospettiva e bianco e nero", async () => {
    const o = await immagini(), r = await o.chiedi("scansiona", [await campione("foto.jpg"), 50, false]);
    const veri = [[470, 420], [2640, 560], [2560, 3620], [330, 3480]], sc = Math.max(...veri.map((v, i) => Math.hypot(v[0] - r.punti[i].x, v[1] - r.punti[i].y)));
    raddrizzata = r.colore; pulita = r.bn;
    return [r.trovato && sc < 60 ? "ok" : "no", `Foto da 12 MP: bordi ${s1(r.msBordi)}, raddrizzamento ${s1(r.msRaddrizza)}, filtro ${s1(r.msFiltro)}. Errore sugli angoli ${num(sc)} px su 4032. Motore pronto in ${s1(o.info.ms)}`];
  }],
  ["pdf", "Unire 320 pagine", async () => { const o = await pdf(), r = await o.chiedi("organizza", [300]); return [r.ok ? "ok" : "no", `Unione, eliminazione, rotazione e salvataggio in ${s1(r.msUnisci)} (${num(r.kb)} KB). Motore pronto in ${s1(o.info.ms)}`]; }],
  ["disegno", "Disegnare le pagine", async () => { const r = await (await pdf()).chiedi("disegna", [200]); return ["ok", `${num(r.ms)} ms a pagina, ${r.w}×${r.h} punti`]; }],
  ["redazione", "Oscurare davvero un testo", async () => { const r = await (await pdf()).chiedi("redigi"); return [r.ok ? "ok" : "no", r.ok ? "Il testo oscurato non si trova più con ricerca, estrazione e lettura dei byte del file" : r.motivo || "Il testo è ancora recuperabile"]; }],
  ["password", "Password AES-256", async () => { const r = await (await pdf()).chiedi("password"); libera("pdf"); return [r.ok ? "ok" : "no", `Chiuso, rifiutata la password sbagliata, riaperto in ${s1(r.ms)}`]; }],
  ["tesseract", "OCR Tesseract, italiano", async (passo) => {
    const t = performance.now(), w = await createWorker("ita", OEM.LSTM_ONLY, { workerPath: u("vendor/tess/worker.min.js"), corePath: u("vendor/tess"), langPath: u("vendor/tess"), workerBlobURL: false, cacheMethod: "none" }), t1 = performance.now();
    try { passo("sto leggendo la pagina"); const c = tela(serve(pulita)), r = await w.recognize(c), t2 = performance.now(); return esitoOcr(r.data.text, t2 - t1, t1 - t); } finally { await w.terminate(); }
  }],
  ["paddle-tiny", "OCR PaddleOCR, modello piccolo", (p) => paddle("tiny", p)],
  ["paddle-small", "OCR PaddleOCR, modello medio", (p) => paddle("small", p)],
  ["curva", "Spianare una pagina curva (IA)", async (passo) => {
    const o = new Operaio(u("workers/paddle.js"), { type: "module" });
    try { const c = await o.chiedi("caricaRaddrizza", [FILI]); passo("sto spianando la pagina"); const im = await immagini(), s = await im.chiedi("scansiona", [await campione("foto-curva.jpg"), 50, false]); s.bn.close(); const r = await o.chiedi("spiana", [s.colore], [s.colore]);
      const d = `${r.img.width}×${r.img.height}`; r.img.close(); return ["ok", `${s1(r.ms)} per pagina (${d}). Motore pronto in ${s1(c.ms)}`]; } finally { o.chiudi(); }
  }],
  ["word", "Word in PDF, motore leggero", async () => {
    const o = new Operaio(u("workers/office.js"), { type: "module" });
    try { const r = await o.chiedi("leggero", [new Uint8Array(await (await fetch("campioni/preventivo.docx")).arrayBuffer())]), p = await pdf(), e = await p.chiedi("esamina", [r.pdf]); return [controllaWord(e) && e.pagine === 2 ? "ok" : "att", `${s1(r.msCarica + r.ms)}, pagine: ${e.pagine} (attese 2)`]; } finally { o.chiudi(); libera("pdf"); }
  }],
];
const controllaWord = (e) => ["sostituzione della caldaia", "1.450,00", "Seconda pagina", "à è é ì ò ù €"].every((t) => e.testo.replace(/\s+/g, " ").includes(t));
const tela = (b) => { const c = document.createElement("canvas"); c.width = b.width; c.height = b.height; c.getContext("2d").drawImage(b, 0, 0); return c; };
async function esitoOcr(testo, ms, avvio) { const e = errori(await attesa, testo); return [e.cer < 0.05 ? "ok" : "att", `${s1(ms)} a pagina, ${num(e.cer * 100, 1)}% di caratteri sbagliati. Motore pronto in ${s1(avvio)}`]; }
async function paddle(nome, passo) {
  serve(raddrizzata);
  const o = new Operaio(u("workers/paddle.js"), { type: "module" });
  try { const c = await o.chiedi("carica", [nome, FILI]); passo("sto leggendo la pagina"); const r = await o.chiedi("leggi", [await createImageBitmap(raddrizzata)]); const e = await esitoOcr(r.testo, r.ms, c.ms); e[1] += `, ${FILI} thread`; return e; } finally { o.chiudi(); }
}
$("#avvia").onclick = async (ev) => {
  const b = ev.currentTarget; b.disabled = true; await pronto; let veglia; try { veglia = await navigator.wakeLock?.request("screen"); } catch {}
  for (const [id, titolo, fn] of PROVE) { b.textContent = `In corso: ${titolo}`; await prova(A, id, titolo, fn); }
  raddrizzata?.close(); pulita?.close(); raddrizzata = pulita = null; libera("img"); veglia?.release(); b.disabled = false; b.textContent = "Ripeti le prove";
};

/* ---------- 2. scansione vera ---------- */
let flusso, vivo = false; const S = "#esitiscan", stato = (t) => ($("#stato").textContent = t);
$("#apri").onclick = async () => {
  if (vivo) return fermaVideo();
  try {
    await pronto; stato("Apro la fotocamera");
    flusso = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
    const v = $("#video"); v.srcObject = flusso; await v.play(); $("#mirino").hidden = $("#scatta").hidden = false; $("#apri").textContent = "Chiudi la fotocamera"; vivo = true; stato("Inquadra il foglio: il contorno verde lo segue");
    const tr = flusso.getVideoTracks()[0], st = tr.getSettings(), cp = tr.getCapabilities?.() || {}, o = await immagini(); let n = 0, tot = 0, trov = 0, da = performance.now();
    const cv = $("#tratto"), x = cv.getContext("2d");
    while (vivo) {
      if (v.videoWidth) {
        const k = 480 / Math.max(v.videoWidth, v.videoHeight), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k), b = await createImageBitmap(v, { resizeWidth: w, resizeHeight: h }), r = await o.chiedi("bordi", [b], [b]);
        if (!vivo) break; if (cv.width !== w) { cv.width = w; cv.height = h; } x.clearRect(0, 0, w, h);
        if (r.punti) { trov++; x.beginPath(); r.punti.forEach((p, i) => x[i ? "lineTo" : "moveTo"](p.x, p.y)); x.closePath(); x.fillStyle = "#14b89a40"; x.fill(); x.lineWidth = 3; x.strokeStyle = "#2be3c0"; x.stroke(); }
        n++; tot += r.ms; const t = performance.now() - da; $("#info").textContent = `${v.videoWidth}×${v.videoHeight}, ${num((n * 1000) / t, 1)} letture/s`;
        if (n % 20 === 0) segna(S, "vivo", "Fotocamera dal vivo", "ok", `Video ${v.videoWidth}×${v.videoHeight}${cp.width ? ` (massimo dichiarato ${cp.width.max}×${cp.height.max})` : ""}, ${num(st.frameRate || 0)} fps; ricerca del foglio ${num((n * 1000) / t, 1)} volte al secondo, foglio visto nel ${num((trov / n) * 100)}% dei casi; torcia ${cp.torch ? "sì" : "no"}, scatto pieno ${"ImageCapture" in self ? "sì" : "no"}`);
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
  } catch (e) { fermaVideo(); stato(e.name === "NotAllowedError" ? "Permesso negato. Consenti la fotocamera a questo sito nelle impostazioni di Safari e riprova." : "La fotocamera non si apre: " + e.message); segna(S, "vivo", "Fotocamera dal vivo", "no", e.name + ": " + e.message); }
};
function fermaVideo() { vivo = false; flusso?.getTracks().forEach((t) => t.stop()); $("#mirino").hidden = $("#scatta").hidden = true; $("#apri").textContent = "Apri la fotocamera dal vivo"; stato(""); }
$("#scatta").onclick = async () => { const b = await createImageBitmap($("#video")); fermaVideo(); elabora(b, "video", "Dal video"); };
for (const [id, k, t] of [["#foto", "foto", "Fotocamera di iOS"], ["#file", "file", "Foto o file scelto"]]) $(id).onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; fermaVideo(); stato("Apro la foto"); try { elabora(await createImageBitmap(f), k, t); } catch (er) { stato("Questa immagine non si apre: " + er.message); } };

async function elabora(b, chiave, titolo) {
  const W = b.width, H = b.height; stato("Cerco il foglio e pulisco l'immagine");
  try {
    const o = await immagini(), t = performance.now(), r = await o.chiedi("scansiona", [b, 50, true], [b]), ms = performance.now() - t;
    segna(S, "scan-" + chiave, "Scansione: " + titolo, r.trovato ? "ok" : "att", `Immagine ${W}×${H}, pagina finale ${r.w}×${r.h} (circa ${num(Math.max(r.w, r.h) / 11.69)} dpi su A4), ${r.trovato ? "foglio trovato" : "foglio non trovato, uso l'immagine intera"}, ${s1(ms)} in tutto (filtro ${s1(r.msFiltro)})`);
    document.querySelectorAll(".scan .riga").forEach((e) => e.remove()); document.getElementById("s-" + chiave)?.remove();
    const d = Object.assign(document.createElement("div"), { className: "scan", id: "s-" + chiave });
    d.innerHTML = `<h3></h3><div class="confronto" style="--x:35%"><canvas class="sotto"></canvas><canvas class="sopra"></canvas></div><label class="riga">Intensità<input type="range" min="0" max="100" value="50"></label><div class="bottoni"><button class="leggi">Leggi il testo</button><button class="manda">Condividi il PDF</button></div><pre hidden></pre>`;
    d.querySelector("h3").textContent = `${titolo}: a sinistra l'originale, a destra il filtro`; $("#scansioni").prepend(d);
    const sotto = d.querySelector(".sotto"), sopra = d.querySelector(".sopra"), metti = (c, i) => { c.width = i.width; c.height = i.height; c.getContext("2d").drawImage(i, 0, 0); i.close(); };
    metti(sopra, r.colore); metti(sotto, r.bn);
    const cf = d.querySelector(".confronto"); cf.onpointerdown = cf.onpointermove = (e) => { if (e.type === "pointermove" && !e.buttons && e.pointerType !== "touch") return; const q = cf.getBoundingClientRect(); cf.style.setProperty("--x", Math.max(0, Math.min(100, ((e.clientX - q.left) / q.width) * 100)) + "%"); };
    let occ = false, ultimo; const reg2 = d.querySelector("input"); reg2.oninput = async () => { ultimo = +reg2.value; if (occ) return; occ = true; while (ultimo !== undefined) { const f = ultimo; ultimo = undefined; try { metti(sotto, (await o.chiedi("filtra", [f])).bn); } catch (e) { stato("Filtro interrotto: " + e.message); } } occ = false; };
    d.querySelector(".leggi").onclick = async (e) => {
      const bt = e.currentTarget, pre = d.querySelector("pre"); bt.disabled = true; bt.textContent = "Leggo"; const w = new Operaio(u("workers/paddle.js"), { type: "module" });
      try { await w.chiedi("carica", ["tiny", FILI]); const q = await w.chiedi("leggi", [await createImageBitmap(sopra)]); pre.textContent = q.testo || "Nessun testo trovato"; pre.hidden = false; segna(S, "ocr-" + chiave, "OCR su: " + titolo, "ok", `${s1(q.ms)}, ${q.testo.length} caratteri letti (il testo non entra nei risultati)`); }
      catch (er) { stato("Lettura non riuscita: " + er.message); } finally { w.chiudi(); bt.disabled = false; bt.textContent = "Leggi il testo"; }
    };
    d.querySelector(".manda").onclick = async (e) => {
      const bt = e.currentTarget;
      if (!bt.file) { bt.disabled = true; bt.textContent = "Preparo il PDF"; const j = new Uint8Array(await (await new Promise((k) => sotto.toBlob(k, "image/jpeg", 0.85))).arrayBuffer()); const q = await (await pdf()).chiedi("daImmagini", [[j]], [j.buffer]); libera("pdf"); bt.file = new File([q.by], "Scansione.pdf", { type: "application/pdf" }); bt.disabled = false; bt.textContent = `Invia (${num(bt.file.size / 1024)} KB)`; reg2.addEventListener("input", () => { bt.file = null; bt.textContent = "Condividi il PDF"; }, { once: true }); return; }
      if (!navigator.canShare?.({ files: [bt.file] })) return segna(S, "condividi", "Menu Condividi", "no", "Questo browser non condivide file");
      try { await navigator.share({ files: [bt.file] }); segna(S, "condividi", "Menu Condividi", "ok", "PDF passato al menu di iOS"); } catch (er) { if (er.name !== "AbortError") segna(S, "condividi", "Menu Condividi", "no", er.message); }
    };
    stato("");
  } catch (e) { stato("Elaborazione non riuscita: " + e.message); segna(S, "scan-" + chiave, "Scansione: " + titolo, "no", `Immagine ${W}×${H}: ${e.message}`); }
}

/* ---------- 3. prove pesanti ---------- */
const P = "#pesanti";
$("#libre").onclick = async (ev) => {
  const b = ev.currentTarget; b.disabled = true; await pronto; Object.keys(operai).forEach(libera);
  await prova(P, "libreoffice", "Word in PDF con LibreOffice", async (passo) => {
    if (!self.crossOriginIsolated) return ["no", "Serve il multi-thread, che qui non è attivo"]; passo("scarico e avvio il motore");
    const { converti } = await import(u("libreoffice.js")), r = await converti(new Uint8Array(await (await fetch("campioni/preventivo.docx")).arrayBuffer()), (i) => passo(`${num(i.percent || 0)}% ${i.message || ""}`)), e = await (await pdf()).chiedi("esamina", [new Uint8Array(r.pdf)]); libera("pdf");
    return [controllaWord(e) ? "ok" : "att", `Avvio ${s1(r.msAvvio)}, conversione ${s1(r.ms)}, tentativi ${r.tentativi}, pagine: ${e.pagine} (attese 2)`];
  }); b.disabled = false;
};
$("#memoria").onclick = async (ev) => {
  const b = ev.currentTarget; b.disabled = true; Object.keys(operai).forEach(libera);
  await prova(P, "memoria", "Memoria usabile", async (passo) => { let pezzi = [], mb = 0; try { while (mb < 2048) { const p = new Uint8Array(64 << 20); for (let i = 0; i < p.length; i += 4096) p[i] = i; pezzi.push(p); mb += 64; passo(`arrivato a ${mb} MB`); await new Promise((r) => setTimeout(r, 120)); } } catch { const m = mb; pezzi = null; return ["ok", `Limite a ${m} MB, con errore gestibile`]; } pezzi = null; return ["ok", "Oltre 2048 MB"]; });
  b.disabled = false;
};

/* ---------- 4. senza rete ---------- */
$("#offline").onclick = () => prova("#rete", "offline", "Funziona senza rete", async () => {
  if (navigator.onLine) return ["att", "Il telefono è ancora in rete: attiva la modalità aereo e riprova"];
  const p = await pdf(), r = await p.chiedi("organizza", [10]); libera("pdf"); const o = await immagini(); return [r.ok && o ? "ok" : "no", "Pagina, motore PDF e motore immagini partono senza rete"];
});

$("#copia").onclick = async (ev) => {
  const t = [`SlabPDF M0, versione ${document.body.dataset.versione}`, ...Object.values(reg.esiti).map((e) => `${SEGNO[e.stato]} ${e.titolo}: ${e.testo}`)].join("\n"), b = ev.currentTarget;
  try { await navigator.clipboard.writeText(t); b.textContent = "Copiati: incollali nella chat"; } catch { let p = $("#testo-copia"); if (!p) { p = document.createElement("pre"); p.id = "testo-copia"; $("main").append(p); } p.textContent = t; p.scrollIntoView(); b.textContent = "Seleziona il testo qui sopra"; }
  setTimeout(() => (b.textContent = "Copia i risultati"), 4000);
};
self.__slab = { reg, elabora }; // usato dai test
