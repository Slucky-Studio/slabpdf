// Catalogo: compaiono solo gli strumenti che funzionano davvero.
import { $, $$, ui, u, ic, apri, chiudi, nota, chiediPw, condividi, pag, peso, nomeFile, esc } from "./ui.js";
import { chiedi } from "./motori.js"; import { leggiFile } from "./archivio.js"; import { sposta } from "./gesti.js";
import { firmaSu } from "./extra.js"; import { tipiDati, legaTipi, oscuraTanti } from "./segna.js"; import { firmaDigitale } from "./firma-digitale.js"; import { mostraConfronto } from "./confronta.js";
const P = "pag:Quali pagine";
const AVVISO_FIRMA = "Il PDF di partenza era firmato digitalmente: in questa copia la firma non vale più";
// L'ordine disegna la scheda Strumenti: la prima categoria è la card grande (un multiplo di 4), le altre vanno a coppie, sinistra e destra.
// Aggiungendo uno strumento, tenere pari le due card di ogni coppia: scripts/collaudo.mjs lo controlla.
export const CAT = [
  ["Organizza", "b", [
    ["Unisci", "unisci", "Mette più PDF in un solo documento, nell'ordine che vedi.", ["files"], "Uniti"],
    ["Dividi", "dividi", "Separa un PDF in più documenti.", ["doc", "seg:modo:Come dividere:Ogni pagina|Ogni 2 pagine|A metà|Intervallo"], "Parte"],
    ["Riordina", "pagine", "Tieni premuta una pagina e spostala.", ["doc", "ord"], "Riordinato"],
    ["Estrai pagine", "pdf", "Crea un PDF con le pagine scelte.", ["doc", P], "Estratte"],
    ["Elimina pagine", "cestino", "Toglie le pagine scelte. L'originale resta.", ["doc", P], "Ridotto"],
    ["Ruota", "ruota", "Gira le pagine scelte.", ["doc", P, "seg:verso:Verso:A destra|A sinistra|Capovolgi"], "Ruotato"],
    ["Numeri pagina", "num", "Aggiunge il numero a ogni pagina.", ["doc", "seg:dove:Dove:In basso|In basso a destra|In alto", "seg:formato:Formato:1|1 di 3|Pagina 1"], "Con numeri"],
    ["Ritaglia", "forbici", "Nasconde i margini. Il contenuto tagliato resta nel file.", ["doc", "range:mm:Margine da togliere:1:50:10: mm"], "Ritagliato"]]],
  ["Converti", "a", [
    ["PDF in foto", "foto", "Una foto per ogni pagina.", ["doc", P, "seg:tipo:Formato:JPG|PNG", "seg:qualita:Qualità:Normale|Alta"], ""],
    ["Foto in PDF", "pdf", "Le foto così come sono, senza cercare il foglio.", ["foto", "seg:a4:Pagina:A4|Grande come la foto"], ""],
    ["PDF in Word", "word", "Testo, tabelle e immagini da modificare in Word. L'impaginazione può spostarsi.", ["doc"], ""],
    ["Word in PDF", "word", "Trasforma un file .docx in PDF. La resa è simile, non identica.", ["uff:.docx"], ""],
    ["PDF in Excel", "tab", "Ogni tabella del PDF diventa un foglio. Il resto del testo non viene copiato.", ["doc"], ""],
    ["Excel in PDF", "tab", "Trasforma un file .xlsx in PDF, con le colonne adattate alla pagina.", ["uff:.xlsx"], ""],
    ["Estrai testo", "evid", "Copia il testo dei PDF che lo contengono.", ["doc"], ""]]],
  ["Modifica", "i", [
    ["Annota", "evid", "Evidenzia, sottolinea, disegna, scrivi testo e note. Si possono cancellare anche dopo.", ["doc"], ""],
    ["Firma", "firma", "Metti la tua firma su una o più pagine. L'originale resta.", ["doc"], "Firmato"],
    ["Firma digitale", "cert", "Firma con un certificato: se poi il PDF viene modificato, si vede. L'originale resta.", ["doc"], ""],
    ["Filigrana", "goccia", "Una scritta leggera su tutte le pagine.", ["doc", "testo:scritta:Scritta:COPIA", "range:trasparenza:Trasparenza:10:95:75:%", "seg:direzione:Direzione:Diagonale|Dritta"], "Filigrana"],
    ["Intestazioni", "testo", "Testo in alto e in basso su ogni pagina.", ["doc", "testo:alto:In alto:", "testo:basso:In basso:", "sw:data:Aggiungi la data di oggi:0"], "Intestato"],
    ["Proprietà", "matita", "Titolo e autore scritti dentro il file.", ["doc", "testo:titolo:Titolo:", "testo:autore:Autore:", "sw:pulisci:Cancella gli altri dati nascosti:1"], "Proprietà"],
    ["Riconosci testo", "leggi", "Legge le scansioni: poi il testo si può cercare, selezionare e copiare.", ["doc", "seg:modo:Lettura:Veloce|Precisa"], ""]]],
  ["Sicurezza", "r", [
    ["Oscura", "oscura", "Cancella davvero i dati riservati, in una copia. L'originale resta.", ["doc"], ""],
    ["Password", "lucch", "Senza password il PDF non si apre. Se la dimentichi non si può recuperare.", ["doc", "pw:pw:Password", "pw:pw2:Ripeti la password"], "Protetto"],
    ["Sblocca", "chiave", "Toglie la password a un PDF, se la conosci.", ["doc"], "Sbloccato"]]],
  ["Ottimizza", "v", [
    ["Comprimi", "comp", "Riduce il peso delle immagini. Il testo resta nitido.", ["doc", "seg:livello:Quanto:Medio|Poco|Molto"], "Leggero"],
    ["Ripara", "ok", "Prova a recuperare un PDF rovinato.", ["doc"], "Riparato"],
    ["Confronta", "confr", "Mette a confronto due PDF: parole cambiate e differenze che si vedono.", ["due"], ""]]],
];
export const T = {}; CAT.forEach(([cn, c, v]) => v.forEach(([n, i, d, o, r]) => (T[n] = { n, i, d, o, r, c, cn })));
export const PREDEFINITI = ["Unisci", "Dividi", "Comprimi", "Ruota", "PDF in foto", "Password", "Ritaglia", "Estrai testo"];
// Questi lavorano su un documento per volta: le pagine si scelgono a mano, o si scrive e si firma sopra.
const UNO_SOLO = ["Riordina", "Estrai pagine", "Elimina pagine", "Annota", "Firma", "Firma digitale"];
let A; export const collega = (app) => (A = app); // app.js presta archivio ed elenchi
const pwNote = new Map(); export const pwDi = (d) => pwNote.get(d.id);
/** Esegue f(pw) chiedendo la password finché serve. null = l'utente ha rinunciato. */
export async function conPw(d, f) { let pw = pwNote.get(d.id), sb = false; for (;;) try { const r = await f(pw); if (pw) pwNote.set(d.id, pw); return r; } catch (e) { if (!/^PASSWORD/.test(e.message)) throw e; pw = await chiediPw(d.n, sb || e.message !== "PASSWORD"); sb = true; if (pw === null) return null; } }
const NIENTE = { Dividi: "non c'è niente da dividere", Riordina: "non c'è niente da spostare", "Estrai pagine": "l'hai già così com'è", "Elimina pagine": "se la togli non resta nulla" };
export function strumento(nome, parti) {
  const t = T[nome], multi = t.o.includes("files"), anche = t.o.includes("doc") && !UNO_SOLO.includes(nome), ok = A.docs.filter((d) => d); let sc = parti ? [...parti] : multi || t.o.includes("due") ? [] : ok.slice(0, 1), foto = [], uff = null, io = 0;
  $("#tt").textContent = nome; ui.vai("tool"); const tc = $("#tc"); tc.classList.toggle("toglie", nome === "Elimina pagine"); let tratti = [[1, sc[0]?.p || 1]];
  const riga = (d, a) => A.rigaDoc(d, a);
  const dis = async () => {
    const mio = ++io;
    if (!ok.length && !A.docs.length && !t.o.includes("foto") && !t.o[0].startsWith("uff")) { tc.innerHTML = `<p class="nota2">${t.d}</p><div class="lastra"><p class="vuoto">Non hai ancora documenti.</p></div><button class="pieno grande" data-f="importa" style="margin-top:16px">Importa un PDF</button>`; return; }
    // Con una pagina sola non c'è niente da scegliere: via le schede, e dove non resta nulla da fare lo si dice.
    const tanti = anche && sc.length > 1, sola = !multi && sc.length === 1 && sc[0].p === 1, niente = sola && NIENTE[nome];
    tc.innerHTML = `<p class="nota2">${t.d}</p>` + t.o.map((o) => {
      const [k, id, l, a, b, c, un] = o.split(":");
      if (k === "doc" || k === "files") return `<div class="lastra el"><header><h2>${multi || tanti ? "Documenti" : "Documento"}</h2><span class="due-link">${tanti ? "" : `<button class="link" data-camb>${multi ? "Aggiungi" : "Cambia"}</button>`}${anche ? `<button class="link" id="piufile">${tanti ? "Aggiungi" : "Più file"}</button>` : ""}</span></header><div id="scelti">${sc.map((d) => (multi || tanti ? riga(d, "togli").replace("#va", "#x") : riga(d, "camb"))).join("") || `<p class="vuoto">${multi ? "Aggiungi almeno 2 documenti" : "Scegli un documento"}.</p>`}</div></div>`;
      if (k === "due") return ["Prima", "Dopo"].map((z, i) => `<div class="lastra el"><header><h2>${z}</h2>${sc[i] ? `<button class="link" data-lato="${i}">Cambia</button>` : ""}</header>${sc[i] ? riga(sc[i], "x").replace("<button ", `<button data-lato="${i}" `) : `<button class="voce" data-lato="${i}"><div><b>Scegli il documento</b></div></button>`}</div>`).join("");
      if (k === "foto") return `<button class="lastra sw" id="scf"><span>${foto.length ? (foto.length === 1 ? "1 foto scelta" : foto.length + " foto scelte") : "Scegli le foto"}</span>${u("va").replace("<svg", '<svg style="width:18px"')}</button>`;
      if (k === "uff") return `<button class="lastra sw" id="scu"><span>${uff ? esc(uff.name) : "Scegli il file " + id}</span>${u("va").replace("<svg", '<svg style="width:18px"')}</button>`;
      if (sola && (k === "pag" || k === "ord" || id === "modo" && nome === "Dividi" || niente && k !== "doc")) return "";
      if (tanti && k === "pag") return "";
      if (k === "seg") return `<div class="lastra campo"><b>${l}</b><div class="segm" data-id="${id}">${a.split("|").filter((z) => !tanti || z !== "Intervallo").map((z, i) => `<button aria-pressed="${!i}">${z}</button>`).join("")}</div></div>`;
      if (k === "pag" || k === "ord") return `<div class="lastra campo"><b>${k === "pag" ? id : "Tieni premuto e sposta"}</b>${k === "pag" ? '<div class="segm" style="margin-bottom:14px"><button id="tutte">Tutte</button><button id="nessuna">Nessuna</button></div>' : ""}<div class="pgg" data-${k}><span class="attesa"></span></div></div>`;
      if (k === "range") return `<div class="lastra campo"><b>${l}</b><div class="int2"><input type="range" data-id="${id}" min="${a}" max="${b}" value="${c}" data-u="${un}" aria-label="${l}"><output>${c}${un}</output></div></div>`;
      if (k === "testo" || k === "pw") return `<label class="lastra campo"><b>${l}</b><input class="scrivi" data-id="${id}" autocomplete="off" maxlength="120" ${k === "pw" ? 'type="password"' : `value="${esc(a || "")}"`}></label>`;
      return `<button class="lastra sw" role="switch" data-id="${id}" aria-checked="${a === "1"}"><span>${l}</span><i></i></button>`;
    }).join("") + (tanti && nome === "Oscura" ? `${tipiDati()}<label class="lastra campo" style="margin-top:14px"><b>E anche una parola o frase</b><input class="scrivi" id="oqp" autocomplete="off" autocapitalize="off" maxlength="80"></label>` : "") + (nome === "Dividi" && !tanti ? '<div class="lastra campo" id="tratti" hidden></div>' : "") + (tanti && t.o.includes(P) ? `<p class="nota2">Vale per tutte le pagine di ogni documento.</p>` : "") + `<div id="es"></div>` + (niente ? `<div class="lastra campo" id="niente"><b style="margin:0">Questo documento ha una sola pagina: ${niente}.</b></div>` : `<button class="pieno grande" id="fai">${tanti ? (nome === "Oscura" ? `Cerca in ${sc.length} file` : `${nome}: ${sc.length} file`) : nome}</button>`);
    if (tanti && nome === "Oscura") legaTipi(tc); if ($("#piufile")) $("#piufile").onclick = () => scegliTanti();
    tc.querySelectorAll(".segm[data-id]").forEach((g) => (g.onclick = (e) => { const b = e.target.closest("button"); if (b) g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); if (b && $("#tratti")) { $("#tratti").hidden = b.textContent !== "Intervallo"; segnaTratti(); } }));
    tc.querySelectorAll("[role=switch]").forEach((b) => (b.onclick = () => b.setAttribute("aria-checked", b.getAttribute("aria-checked") !== "true")));
    tc.querySelectorAll("input[type=range]").forEach((r) => (r.oninput = () => (r.nextElementSibling.value = r.value + r.dataset.u)));
    if ($("#scf")) $("#scf").onclick = () => A.scegliFoto((f) => { foto = f; dis(); });
    if ($("#scu")) $("#scu").onclick = () => A.scegliUfficio(t.o[0].slice(4), (f) => { uff = f; dis(); });
    tc.querySelectorAll("[data-togli]").forEach((b) => (b.onclick = () => { sc = sc.filter((d) => d.id !== b.dataset.togli); dis(); }));
    tc.querySelectorAll("[data-camb]").forEach((b) => (b.onclick = () => multi ? scegliTanti() : scegliUno()));
    tc.querySelectorAll("[data-lato]").forEach((b) => (b.onclick = () => scegliUno((d) => { sc[+b.dataset.lato] = d; dis(); })));
    if ($("#fai")) $("#fai").onclick = fai;
    const g = tc.querySelector(".pgg[data-pag],.pgg[data-ord]");
    if (g && sc[0] && !tanti) {
      const ord = "ord" in g.dataset;
      if (await miniature(g, mio, ord ? "" : 'aria-pressed="false"')) {
        if (ord) sposta(g, () => {}); else { g.onclick = (e) => { const b = e.target.closest("[data-p]"); if (b) b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true"); }; const tu = (v) => () => g.querySelectorAll("[data-p]").forEach((b) => b.setAttribute("aria-pressed", v)); $("#tutte").onclick = tu(true); $("#nessuna").onclick = tu(false); }
      }
    }
  };
  /** Riempie la griglia con le pagine del documento; le immagini arrivano man mano che si vedono. */
  async function miniature(g, mio, attr) {
    try {
      const blob = await leggiFile(sc[0].id), mis = await conPw(sc[0], (pw) => chiedi("pdf", "leggi", [blob, pw])); if (mio !== io) return; if (!mis) { g.innerHTML = '<p class="vuoto">Serve la password.</p>'; return; }
      g.innerHTML = mis.map((_, i) => `<button data-p="${i}" ${attr} aria-label="Pagina ${i + 1}"><span>${i + 1}</span></button>`).join("");
      const c = document.createElement("canvas"), oss = new IntersectionObserver((v) => v.forEach(async (z) => { if (!z.isIntersecting || z.target.dataset.fatta) return; z.target.dataset.fatta = 1; try { const { b } = await chiedi("pdf", "pagina", [+z.target.dataset.p, 150]); if (mio !== io) return b.close(); c.width = b.width; c.height = b.height; c.getContext("2d").drawImage(b, 0, 0); b.close(); z.target.style.backgroundImage = `url(${c.toDataURL("image/jpeg", 0.7)})`; z.target.classList.add("ha"); } catch {} }), { root: $("#tool"), rootMargin: "200px" }); g.querySelectorAll("[data-p]").forEach((b) => oss.observe(b));
      return true;
    } catch (e) { if (mio === io) g.innerHTML = `<p class="vuoto">${esc(e.message)}</p>`; }
  }
  const usaDoc = (d) => { sc = [d]; tratti = [[1, d.p || 1]]; dis(); };
  const piu = `<button class="tondo lastra" id="piuu" aria-label="Importa un documento nuovo">${u("piu")}</button>`;
  function scegliUno(poi = usaDoc) {
    apri("Scegli un documento", `<div class="lastra el">${A.docs.map((d) => riga(d, "pr")).join("") || '<p class="vuoto">Non hai ancora documenti: usa il +.</p>'}</div>`, (f) => {
      f.querySelectorAll("[data-pr]").forEach((z) => (z.onclick = () => { chiudi(); poi(A.docs.find((x) => x.id === z.dataset.pr)); }));
      $("#piuu").onclick = () => A.importa((n) => { if (n.length) { chiudi(); poi(n[0]); } });
    }, piu);
  }
  /** Unisci: si spuntano tutti i documenti che servono; con + se ne importano di nuovi. */
  function scegliTanti(scelti = sc.map((d) => d.id)) {
    apri("Scegli i documenti", `<div class="lastra el spunte">${A.docs.map((d) => riga(d, "sp").replace("<button ", `<button role="checkbox" aria-checked="${scelti.includes(d.id)}" `)).join("") || '<p class="vuoto">Non hai ancora documenti: usa il +.</p>'}</div><button class="pieno grande" id="agg2">Fatto</button>`, (f) => {
      const conta = () => ($("#agg2").textContent = scelti.length ? (scelti.length === 1 ? "Usa 1 documento" : `Usa ${scelti.length} documenti`) : "Fatto");
      f.querySelectorAll("[data-sp]").forEach((b) => (b.onclick = () => { const id = b.dataset.sp, c = scelti.includes(id); scelti = c ? scelti.filter((z) => z !== id) : [...scelti, id]; b.setAttribute("aria-checked", !c); conta(); })); conta();
      $("#agg2").onclick = () => { sc = scelti.map((id) => A.docs.find((d) => d.id === id)).filter(Boolean); chiudi(); dis(); };
      $("#piuu").onclick = () => A.importa((n) => scegliTanti([...scelti, ...n.map((d) => d.id)]));
    }, piu);
  }
  let att = 0, inizio = 0; // intervallo che si sta scegliendo e sua prima pagina toccata
  function segnaPagine() {
    $$("#gint [data-p]").forEach((z) => { const p = +z.dataset.p + 1, i = tratti.findIndex(([a, b]) => p >= a && p <= b); z.setAttribute("aria-pressed", i >= 0); if (i >= 0 && tratti.length > 1) z.dataset.n = i + 1; else delete z.dataset.n; });
    $$("#righe .tratto").forEach((r, i) => { r.classList.toggle("att", tratti.length > 1 && i === att); r.querySelectorAll("input").forEach((z, j) => { if (document.activeElement !== z) z.value = tratti[i][j] || ""; }); });
  }
  function segnaRighe() {
    const n = sc[0]?.p || 1; att = Math.min(att, tratti.length - 1);
    $("#righe").innerHTML = tratti.map((t, i) => `<div class="tratto" data-r="${i}">Da <input class="scrivi" inputmode="numeric" data-t="${i}" data-j="0" aria-label="Da pagina"> a <input class="scrivi" inputmode="numeric" data-t="${i}" data-j="1" aria-label="A pagina">${tratti.length > 1 ? `<button class="tondo lastra" data-via="${i}" aria-label="Togli">${u("x")}</button>` : ""}</div>`).join("");
    $$("#righe input").forEach((z) => { z.oninput = () => { tratti[+z.dataset.t][+z.dataset.j] = parseInt(z.value, 10); segnaPagine(); }; z.onfocus = () => { att = +z.dataset.t; inizio = 0; segnaPagine(); z.select(); }; });
    $$("#righe [data-r]").forEach((z) => (z.onclick = () => { att = +z.dataset.r; segnaPagine(); }));
    $$("#righe [data-via]").forEach((z) => (z.onclick = (e) => { e.stopPropagation(); tratti.splice(+z.dataset.via, 1); inizio = 0; segnaRighe(); }));
    $("#altrotr").onclick = () => { const da = Math.min(n, (tratti[tratti.length - 1][1] || 0) + 1); tratti.push([da, da]); att = tratti.length - 1; inizio = 0; segnaRighe(); };
    segnaPagine();
  }
  async function segnaTratti() {
    const b = $("#tratti"), n = sc[0]?.p || 1; if (!b || b.hidden || b.firstChild) return;
    b.innerHTML = `<b>Tocca la prima e l'ultima pagina</b><p class="nota2">Ogni intervallo diventa un documento (pagine: ${n}).</p><div id="righe"></div><button class="lastra grande" id="altrotr">Aggiungi intervallo</button><div class="pgg" id="gint"></div>`;
    att = 0; inizio = 0; segnaRighe();
    const g = $("#gint"); g.onclick = (e) => { const z = e.target.closest("[data-p]"); if (!z) return; const p = +z.dataset.p + 1; if (inizio) { tratti[att] = [Math.min(inizio, p), Math.max(inizio, p)]; inizio = 0; } else { inizio = p; tratti[att] = [p, p]; } segnaPagine(); };
    if (await miniature(g, io, 'aria-pressed="false"')) segnaPagine();
  }
  const fai = async () => {
    if (anche && sc.length > 1 && nome === "Oscura") return oscuraTanti(sc, tc, $("#es"), $("#fai"));
    if (nome === "Annota" || nome === "Oscura") return A.segna(sc[0], nome === "Annota" ? "annota" : "oscura");
    if (nome === "Firma") return sc[0] ? firmaPdf(sc[0]) : nota("Scegli un documento");
    if (nome === "Firma digitale") return firmaDigitale(sc[0]);
    if (nome === "Confronta") return confrontaDue();
    const o = {}, es = $("#es"), b = $("#fai"); tc.querySelectorAll("[data-id]").forEach((e) => (o[e.dataset.id] = e.classList.contains("segm") ? e.querySelector("[aria-pressed=true]").textContent : e.type === "range" ? +e.value : e.tagName === "INPUT" ? e.value.trim() : e.getAttribute("aria-checked") === "true"));
    if (nome === "Dividi") o.intervalli = tratti; if (!multi && !sc.length && t.o.includes("doc")) return nota("Scegli un documento");
    if (!multi && sc.length === 1 && sc[0].p === 1 && t.o.includes(P)) o.pagine = [0];
    if (multi && sc.length < 2) return nota("Aggiungi almeno 2 documenti"); if ("pw2" in o) { if (!o.pw) return nota("Scrivi la password"); if (o.pw !== o.pw2) return nota("Le due password sono diverse"); }
    const g = tc.querySelector(".pgg[data-pag],.pgg[data-ord]"); if (g) { const tutte = [...g.querySelectorAll("[data-p]")]; if (!tutte.length) return nota("Le pagine non sono ancora pronte"); if ("ord" in g.dataset) o.ordine = tutte.map((z) => +z.dataset.p); else { o.pagine = tutte.filter((z) => z.getAttribute("aria-pressed") === "true").map((z) => +z.dataset.p); if (!o.pagine.length) return nota("Scegli almeno una pagina"); } }
    if (t.o[0].startsWith("uff") && !uff) return nota("Scegli il file da convertire");
    if (t.o.includes("foto") && !foto.length) return nota("Scegli le foto");
    b.disabled = true; es.innerHTML = '<div class="lastra campo"><b style="margin:0" id="lav"><span class="attesa"></span>Ci sto lavorando</b></div>'; b.scrollIntoView({ block: "end", behavior: "smooth" });
    try {
      if (anche && sc.length > 1) await A.inPausa(() => inSerie(o, es));
      else if (nome === "Riconosci testo") {
        if (!sc[0]) throw new Error("Scegli un documento"); if (!sc[0].p) throw new Error("Il documento è protetto: togli prima la password con Sblocca");
        const r = await A.leggiTesto(sc[0], o.modo === "Precisa" ? "preciso" : "leggero", (l) => { const z = $("#lav"); if (z) z.innerHTML = `<span class="attesa"></span>Leggo la pagina ${l.i + 1} di ${l.n}`; }), t2 = A.testoIntero(r); if (!t2) throw new Error("Non ho trovato testo in queste pagine");
        mostraTesto(es, sc[0], t2, r.solo ? "Il PDF è firmato o ha limiti di modifica: il testo resta solo nell'app" : "Il testo ora è dentro il documento", !r.solo);
      } else if (nome === "Word in PDF" || nome === "Excel in PDF") {
        const r = await chiedi("pdf", "daOffice", [nome === "Word in PDF" ? "word" : "excel", uff]); fatto([await A.aggiungiPdf(uff.name.replace(/\.[a-z]+$/i, "") || "Documento", r.blob)], r.avvisi.join(". "));
      } else if (nome === "PDF in Word" || nome === "PDF in Excel") {
        const x = await inOffice(sc[0], (d, f) => conPw(d, f)); if (!x) { es.innerHTML = ""; return; } const { f, av } = x;
        es.innerHTML = `<div class="lastra campo"><b>${esc(f.name)} pronto, ${peso(f.size)}</b>${av.length ? `<p class="nota2" style="margin:0 0 12px">${av.map(esc).join(". ")}.</p>` : ""}<button class="pieno grande" id="cf">Salva o condividi</button></div>`; $("#cf").onclick = () => condividi([f]); if (self.__slab) self.__slab.ultimo = f;
      } else if (nome === "Foto in PDF") {
        const l = []; for (const [i, f] of foto.entries()) { $("#lav").textContent = `Foto ${i + 1} di ${foto.length}`; const m = await createImageBitmap(f), k = Math.min(1, 3508 / Math.max(m.width, m.height)), c = document.createElement("canvas"); c.width = m.width * k; c.height = m.height * k; c.getContext("2d").drawImage(m, 0, 0, c.width, c.height); m.close(); l.push(await new Promise((z) => c.toBlob(z, "image/jpeg", 0.88))); c.width = c.height = 0; }
        fatto([await A.aggiungiPdf("Foto in PDF", await chiedi("pdf", "pdfDaFoto", [l, o.a4 === "A4"]))]);
      } else if (nome === "PDF in foto") {
        const png = o.tipo === "PNG", f = []; for (const [i, p] of o.pagine.entries()) { $("#lav").textContent = `Pagina ${i + 1} di ${o.pagine.length}`; f.push(new File([await chiedi("pdf", "foto", [p, o.qualita === "Alta" ? 300 : 150, png ? "image/png" : "image/jpeg", 0.88])], `${nomeFile(sc[0].n)} ${p + 1}.${png ? "png" : "jpg"}`, { type: png ? "image/png" : "image/jpeg" })); }
        es.innerHTML = `<div class="lastra campo"><b>${f.length === 1 ? "1 foto pronta" : f.length + " foto pronte"}, ${peso(f.reduce((a, x) => a + x.size, 0))}</b><button class="pieno grande" id="cf">Salva o condividi</button></div>`; $("#cf").onclick = () => condividi(f);
      } else {
        const file = []; let firmato = false; for (const d of sc) { const blob = await leggiFile(d.id), x = await conPw(d, (pw) => chiedi("pdf", "info", [blob, pw])); if (!x) { es.innerHTML = ""; return; } firmato ||= x.firmato; file.push({ blob, pw: pwNote.get(d.id) }); }
        if (nome === "Sblocca" && !file[0].pw) throw new Error("Questo PDF non ha una password");
        const r = await chiedi("pdf", "strumento", [nome, file, o]);
        if (r.testo) mostraTesto(es, sc[0], r.testo, "", true);
        else {
          const n = [], base = multi ? sc[0].n + " e altri" : sc[0].n; for (const [i, f] of r.file.entries()) { const d = await A.aggiungiPdf(`${base} (${t.r.toLowerCase()}${r.file.length > 1 ? " " + (i + 1) : ""})`, f.blob, { pw: nome === "Password" ? o.pw : nome === "Sblocca" ? undefined : file[0].pw, c: sc[0].c }); n.push(d); }
          fatto(n, [r.info || (nome === "Comprimi" ? (n[0].size < sc[0].size * 0.97 ? `Da ${peso(sc[0].size)} a ${peso(n[0].size)}` : "Questo file era già leggero: non si riduce di più") : ""), firmato ? AVVISO_FIRMA : ""].filter(Boolean).join(". "));
        }
      }
    } catch (e) { es.innerHTML = `<div class="lastra campo"><b style="margin:0">Non riuscito. ${esc(e.message)}.</b></div>`; } finally { b.disabled = false; b.scrollIntoView({ block: "end", behavior: "smooth" }); }
    function fatto(n, info) { es.innerHTML = `<div class="lastra el"><header><h2>Fatto</h2></header>${info ? `<p class="nota2" style="margin:10px 14px 4px">${info}.</p>` : ""}${n.map((d) => riga(d)).join("")}</div>`; }
  };
  /** Un PDF in .docx o .xlsx. Una scansione si legge prima. `apre(d, f)` esegue f(password). */
  async function inOffice(d, apre) {
    const word = nome === "PDF in Word"; let blob = await leggiFile(d.id); const senza = await apre(d, (pw) => chiedi("pdf", "senzaTesto", [blob, pw])), pw = pwNote.get(d.id); if (!senza) return null;
    const gia = A.testoLetto(d); let letta = false; // una scansione si legge prima, se non è già stato fatto
    if (senza.length && !(gia && gia.m !== "errore" && gia.t.length && !gia.solo && senza.every((i) => !gia.t[i]?.trim()))) {
      if (pw) throw new Error("È una scansione protetta: togli prima la password con Sblocca"); letta = true;
      const r = await A.leggiTesto(d, "leggero", (l) => { const z = $("#lav"); if (z) z.innerHTML = `<span class="attesa"></span>Leggo la pagina ${l.i + 1} di ${l.n}`; }); if (r?.solo) throw new Error("È una scansione firmata o con limiti di modifica: crea una copia con Estrai pagine e converti quella"); blob = await leggiFile(d.id); if ($("#lav")) $("#lav").innerHTML = '<span class="attesa"></span>Ci sto lavorando';
    }
    const r = await chiedi("pdf", "inOffice", [word ? "word" : "excel", blob, pw]), f = new File([r.blob], nomeFile(d.n) + (word ? ".docx" : ".xlsx"), { type: r.blob.type }), av = [...(r.fogli > 1 ? [`${r.fogli} tabelle, una per foglio`] : []), ...(letta || senza.length || gia && gia.m !== "pdf" && gia.t.some((x) => x.trim()) ? ["Il testo viene da una lettura automatica: controlla numeri e nomi"] : []), ...r.avvisi];
    return { f, av };
  }
  /** Lo stesso lavoro su più documenti, uno alla volta. Quelli che non riescono si saltano e si dicono alla fine. */
  async function inSerie(o, es) {
    const l = [...sc], nati = [], file = [], testi = [], saltati = [], info = new Set(); let prima = 0, dopo = 0;
    const apre = async (d, f) => { try { return await f(pwNote.get(d.id)); } catch (e) { throw /^PASSWORD/.test(e.message) ? new Error("è protetto da password: aprilo una volta o usa Sblocca") : e; } };
    for (const [i, d] of l.entries()) try {
      const z = $("#lav"); if (z) z.innerHTML = `<span class="attesa"></span><span id="lavd">File ${i + 1} di ${l.length}: ${esc(d.n)}</span>`;
      if (nome === "PDF in Word" || nome === "PDF in Excel") { const x = await inOffice(d, apre); file.push(x.f); x.av.forEach((a) => info.add(a)); continue; }
      if (nome === "Riconosci testo") {
        if (!d.p) throw new Error("è protetto: togli prima la password con Sblocca");
        const r = await A.leggiTesto(d, o.modo === "Precisa" ? "preciso" : "leggero", (y) => { if ($("#lavd")) $("#lavd").textContent = `File ${i + 1} di ${l.length}: ${d.n}, pagina ${y.i + 1} di ${y.n}`; }), t2 = A.testoIntero(r); if (!t2) throw new Error("non ho trovato testo"); testi.push([d.n, t2]); continue;
      }
      const blob = await leggiFile(d.id), x = nome === "Sblocca" ? await conPw(d, (pw) => chiedi("pdf", "info", [blob, pw])) : await apre(d, (pw) => chiedi("pdf", "info", [blob, pw])); if (!x) throw new Error("password non inserita");
      const pw = pwNote.get(d.id); if (nome === "Sblocca" && !pw) throw new Error("non ha una password");
      if (nome === "Dividi" && x.pagine < 2) throw new Error("ha una sola pagina");
      if (nome === "PDF in foto") {
        const png = o.tipo === "PNG"; await chiedi("pdf", "leggi", [blob, pw]);
        for (let p = 0; p < x.pagine; p++) file.push(new File([await chiedi("pdf", "foto", [p, o.qualita === "Alta" ? 300 : 150, png ? "image/png" : "image/jpeg", 0.88])], `${nomeFile(d.n)} ${p + 1}.${png ? "png" : "jpg"}`, { type: png ? "image/png" : "image/jpeg" })); continue;
      }
      const r = await chiedi("pdf", "strumento", [nome, [{ blob, pw }], t.o.includes(P) ? { ...o, pagine: Array.from({ length: x.pagine }, (_, p) => p) } : o]);
      if (r.testo) { testi.push([d.n, r.testo]); continue; }
      for (const [q, f] of r.file.entries()) { const n = await A.aggiungiPdf(`${d.n} (${t.r.toLowerCase()}${r.file.length > 1 ? " " + (q + 1) : ""})`, f.blob, { pw: nome === "Password" ? o.pw : nome === "Sblocca" ? undefined : pw, c: d.c }); nati.push(n); dopo += n.size; }
      prima += d.size; if (r.info) info.add(r.info); if (x.firmato) info.add("Qualche PDF era firmato digitalmente: nelle copie la firma non vale più");
    } catch (e) { saltati.push([d.n, e.message]); }
    if (nome === "Comprimi" && nati.length) { info.clear(); info.add(`In tutto da ${peso(prima)} a ${peso(dopo)}`); }
    if (!es.isConnected) return nota(`${nome}: finito${saltati.length ? `, ${saltati.length} saltati` : ""}`);
    const via = saltati.length ? `<div class="gruppo">Saltati</div><div class="lastra lista">${saltati.map(([n, m]) => `<div class="voce"><div><b>${esc(n)}</b><small>${esc(m)}</small></div></div>`).join("")}</div>` : "", detto = [...info].map(esc).join(". ");
    if (testi.length) { es.innerHTML = `<div id="tdi"></div>${via}`; mostraTesto($("#tdi"), { n: "Testi" }, testi.map(([n, x]) => `${n}\n\n${x}`).join("\n\n\n")); }
    else if (file.length) { es.innerHTML = `<div class="lastra campo"><b>${file.length === 1 ? "1 file pronto" : file.length + " file pronti"}, ${peso(file.reduce((a, x) => a + x.size, 0))}</b>${detto ? `<p class="nota2" style="margin:0 0 12px">${detto}.</p>` : ""}<button class="pieno grande" id="cf">Salva o condividi</button></div>${via}`; $("#cf").onclick = () => condividi(file); if (self.__slab) self.__slab.ultimi = file; }
    else es.innerHTML = (nati.length ? `<div class="lastra el"><header><h2>Fatto</h2></header>${detto ? `<p class="nota2" style="margin:10px 14px 4px">${detto}.</p>` : ""}${nati.map((d) => riga(d)).join("")}</div>` : "") + via;
  }
  /** Il confronto ha bisogno del testo: le scansioni non ancora lette si leggono prima. */
  async function confrontaDue() {
    const es = $("#es"), b = $("#fai"); if (!sc[0] || !sc[1]) return nota("Scegli i due documenti"); if (sc[0].id === sc[1].id) return nota("Hai scelto due volte lo stesso documento");
    const lavora = (z) => (es.innerHTML = `<div class="lastra campo"><b style="margin:0" id="lav"><span class="attesa"></span>${z}</b></div>`);
    b.disabled = true; lavora("Ci sto lavorando");
    try {
      const file = []; let letta = false;
      for (const d of sc.slice(0, 2)) {
        let blob = await leggiFile(d.id); const senza = await conPw(d, (pw) => chiedi("pdf", "senzaTesto", [blob, pw])), pw = pwNote.get(d.id); if (!senza) { es.innerHTML = ""; return; }
        const gia = A.testoLetto(d);
        if (senza.length && !pw && !(gia && gia.m !== "errore" && gia.t.length && !gia.solo && senza.every((i) => !gia.t[i]?.trim()))) {
          // se la lettura non riesce si confrontano le immagini
          await A.leggiTesto(d, "leggero", (l) => { const z = $("#lav"); if (z) z.innerHTML = `<span class="attesa"></span>Leggo ${esc(d.n)}: pagina ${l.i + 1} di ${l.n}`; }).catch(() => {}); blob = await leggiFile(d.id); lavora("Ci sto lavorando");
        }
        const m = A.testoLetto(d)?.m; letta ||= m === "leggero" || m === "preciso"; file.push({ n: d.n, blob, pw });
      }
      es.innerHTML = ""; mostraConfronto(file, letta, mostraTesto);
    } catch (e) { es.innerHTML = `<div class="lastra campo"><b style="margin:0">Non riuscito. ${esc(e.message)}.</b></div>`; } finally { b.disabled = false; }
  }
  dis();
}
/** Testo con Copia e Condividi, come .txt o .md. Con `pulito` il testo di un documento arriva anche in paragrafi,
    senza intestazioni ripetute, con titoli, elenchi e tabelle: si può sempre tornare a quello riga per riga. */
export function mostraTesto(es, d, testo, info = "", pulito = false) {
  es.innerHTML = `<div class="lastra campo"><b>Testo</b>${info ? `<p class="nota2" style="margin:0 0 10px">${info}.</p>` : ""}<div class="segm" id="come" hidden style="margin-bottom:10px"><button data-m="pulito" aria-pressed="true">Pulito</button><button data-m="righe" aria-pressed="false">Riga per riga</button></div><div class="letto"></div><button class="pieno grande" id="cpt">Copia tutto</button><div class="due pari" style="margin-top:12px"><button class="lastra" id="cdt">File .txt</button><button class="lastra" id="cdm">File .md</button></div></div>`;
  const q = (s) => es.querySelector(s), righe = { testo, md: testo.replace(/^(Pagina \d+)$/gm, "## $1") }; let buono = null, scelto = righe;
  const usa = (v) => { scelto = v; q(".letto").textContent = v.testo; }; usa(righe);
  q("#cpt").onclick = async () => { try { await navigator.clipboard.writeText(scelto.testo); nota("Copiato"); } catch { nota("Copia non riuscita: usa File .txt"); } };
  q("#cdt").onclick = () => condividi([new File([scelto.testo], nomeFile(d.n) + ".txt", { type: "text/plain" })]);
  q("#cdm").onclick = () => condividi([new File([`# ${d.n}\n\n${scelto.md}`], nomeFile(d.n) + ".md", { type: "text/markdown" })]);
  q("#come").onclick = (e) => { const b = e.target.closest("[data-m]"); if (!b) return; es.querySelectorAll("#come button").forEach((z) => z.setAttribute("aria-pressed", z === b)); usa(b.dataset.m === "pulito" ? buono : righe); };
  if (!pulito) return;
  const lettere = (t) => t.replace(/^Pagina \d+$/gm, "").replace(/[^\p{L}\p{N}]/gu, "").length;
  (async () => {
    const r = await chiedi("pdf", "testoPulito", [await leggiFile(d.id), pwNote.get(d.id)]);
    // se manca molto testo (letture rimaste solo nell'app, pagine particolari) resta quello riga per riga
    if (!q("#come") || lettere(r.testo) < lettere(testo) * 0.7) return; buono = r; q("#come").hidden = false; usa(q('#come [data-m="pulito"]').getAttribute("aria-pressed") === "true" ? r : righe);
  })().catch((e) => console.warn("testo pulito", e));
}
/** Firma su un PDF salvato: nasce una copia firmata, l'originale resta. */
export async function firmaPdf(d, da = 0, poi) {
  try {
    const blob = await leggiFile(d.id), mis = await conPw(d, (pw) => chiedi("pdf", "leggi", [blob, pw])); if (!mis) return;
    const { firmato } = await chiedi("pdf", "info", [blob, pwNote.get(d.id)]);
    firmaSu({
      n: mis.length, da,
      async tela(i) { const { b } = await chiedi("pdf", "pagina", [i, 1600]), c = document.createElement("canvas"); c.width = b.width; c.height = b.height; c.getContext("2d").drawImage(b, 0, 0); b.close(); return c; },
      async salva(tutte) {
        const firme = tutte.flatMap((l, pag) => l.map(({ blob, x, y, w }) => ({ pag, blob, x, y, w }))); if (!firme.length) return nota("Aggiungi almeno una firma");
        const pw = pwNote.get(d.id), r = await chiedi("pdf", "strumento", ["Firma", [{ blob: await leggiFile(d.id), pw }], { firme }]);
        const n = await A.aggiungiPdf(`${d.n} (firmato)`, r.file[0].blob, { pw, c: d.c }); ui.indietro(); poi ? poi(n) : nota("Salvato: " + n.n); if (firmato) nota(AVVISO_FIRMA);
      },
    });
  } catch (e) { nota("Non riesco ad aprirlo: " + e.message); }
}
export const sett = pwNote;
