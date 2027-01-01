import { $, $$, ui, u, ic, esc, mem, nota, apri, chiudi, voce, chiedi1, condividi, tieniFermo, pag, peso, nomeFile } from "./ui.js";
import * as AR from "./archivio.js"; import { FILE } from "../lib/caratteri.js"; import * as CF from "./font.js"; import { chiedi } from "./motori.js"; import { sposta, scorri, tiraGiu, righe } from "./gesti.js";
import { CAT, T, PREDEFINITI, strumento, collega, conPw, sett, firmaPdf, mostraTesto } from "./strumenti.js"; import { avviaScanner, importaFoto, azioniScanner } from "./scanner.js"; import * as OCR from "./ocr.js"; import { scrivi, esportaMd, legaNuovo } from "./nuovo.js"; import { collegaFirma, legaFirma } from "./firma-digitale.js"; import { legaConfronta } from "./confronta.js"; import { ripristina as scopriParti, segna, collegaSegna, avviaSegna, riletto } from "./segna.js"; import { piatto } from "../lib/lettura.js";
/* ---- documenti ---- */
const A = { docs: [], cart: [] }, cop = new Map();
const copertina = (d) => { if (!d.copertina) return ""; if (!cop.has(d.id)) cop.set(d.id, URL.createObjectURL(d.copertina)); return cop.get(d.id); };
const quando = (t) => { const d = new Date(t), o = new Date(), g = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), k = Math.round((g(o) - g(d)) / 864e5); return k === 0 ? "oggi, " + d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : k === 1 ? "ieri" : d.toLocaleDateString("it-IT", { day: "numeric", month: "long", ...(d.getFullYear() !== o.getFullYear() && { year: "numeric" }) }); };
A.rigaDoc = (d, att = "doc") => `<button class="doc" data-${att}="${d.id}"><div class="mini">${d.copertina ? `<img src="${copertina(d)}" alt="">` : u(d.p ? "pdf" : "lucch")}</div><div><b>${esc(d.n)}</b><span>${d.p ? pag(d.p) : "Protetto"}, ${quando(d.data)}</span></div>${u("va")}</button>`;
const mobile = (k, h) => `<div class="rg" data-rg="${k}"><button class="az a1" data-az="r" tabindex="-1">${u("matita")}Rinomina</button><button class="az a2" data-az="e" tabindex="-1">Elimina${u("cestino")}</button>${h}</div>`, rigaMobile = (d) => mobile("d:" + d.id, A.rigaDoc(d));
const vuoto = '<p class="vuoto">Nessun documento. Tocca Scansiona o Importa per iniziare.</p>';
/* In «Recenti» si possono scegliere più documenti: mentre si sceglie l'elenco li mostra tutti. */
let scelti = null;
function elencoRecenti() {
  if (!A.docs.length) scelti = null;
  const b = $("#rsel"), l = $("#docs"); b.hidden = !A.docs.length; b.textContent = scelti ? "Fine" : "Seleziona"; l.classList.toggle("spunte", !!scelti);
  if (!scelti) return (l.innerHTML = A.docs.slice(0, 5).map(rigaMobile).join("") || vuoto);
  for (const id of scelti) if (!A.docs.some((d) => d.id === id)) scelti.delete(id);
  const n = scelti.size;
  l.innerHTML = `<div class="selb"><button class="lastra" id="esel"${n ? "" : " disabled"}>Elimina selezionati${n ? ` (${n})` : ""}</button><button class="pieno rosso" id="etutti">Elimina tutti</button></div>` + A.docs.map((d) => A.rigaDoc(d, "sel").replace("<button ", `<button role="checkbox" aria-checked="${scelti.has(d.id)}" `)).join("");
}
$("#rsel").onclick = () => { scelti = scelti ? null : new Set(); elencoRecenti(); };
ui.esce.home = () => { if (scelti) { scelti = null; elencoRecenti(); } };
$("#docs").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b || !scelti) return;
  if (b.dataset.sel) { const k = b.dataset.sel; scelti.has(k) ? scelti.delete(k) : scelti.add(k); return elencoRecenti(); }
  if (b.id === "esel") return eliminaInsieme(A.docs.filter((d) => scelti.has(d.id)));
  if (b.id === "etutti") { const l = [...A.docs]; apri("Eliminare tutti?", `<p class="nota2">${l.length === 1 ? "Il documento va" : `Tutti i ${l.length} documenti, anche quelli nelle cartelle, vanno`} in «Eliminati di recente»: ${l.length === 1 ? "lo puoi" : "li puoi"} recuperare per ${GIORNI} giorni.</p><button class="pieno grande rosso" id="csi">Elimina tutti</button><button class="lastra grande" data-chiudi style="margin-top:12px">Annulla</button>`, () => ($("#csi").onclick = () => { chiudi(); eliminaInsieme(l); })); }
});
async function eliminaInsieme(l) {
  const via = Date.now(), fatti = []; let errore = "";
  for (const d of l) try { await AR.butta(d.id, via); d.via = via; cestino.push(d); A.docs.splice(A.docs.indexOf(d), 1); fatti.push(d); } catch (e) { errore = e.message; }
  scelti = null; elenchi();
  if (errore) nota(`${l.length - fatti.length} non eliminati: ${errore}`);
  if (fatti.length) nota(fatti.length === 1 ? "Eliminato" : `${fatti.length} documenti eliminati`, async () => { try { await ripristinaDoc(fatti.filter((d) => cestino.includes(d))); } catch (e) { nota("Non ripristinato: " + e.message); } });
}
function elenchi() {
  elencoRecenti(); $("#tutti2").innerHTML = A.docs.map(rigaMobile).join("") || vuoto;
  $("#cartelle").innerHTML = A.cart.map(({ nome, c }) => { const k = A.docs.filter((d) => d.c === nome).length; return mobile("c:" + esc(nome), `<button class="voce" data-qui="${esc(nome)}" data-cart="${esc(nome)}">${ic(c, "cart")}<div><b>${esc(nome)}</b><small>${k === 1 ? "1 documento" : k + " documenti"}</small></div>${u("va").replace("<svg", '<svg style="width:18px;color:var(--faint)"')}</button>`); }).join("") || '<p class="vuoto">Nessuna cartella. Tocca + per crearne una.</p>';
  $("#ncest").textContent = cestino.length || "";
}
const libero = (n) => { let x = n, i = 2; while (A.docs.some((d) => d.n.toLowerCase() === x.toLowerCase())) x = `${n} ${i++}`; return x; };
A.aggiungiPdf = async (n, blob, { pw, c = "", fonti } = {}) => {
  const id = crypto.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2); let r = {}; try { r = await chiedi("pdf", "info", [blob, pw]); } catch (e) { if (!/^PASSWORD/.test(e.message)) throw e; }
  const d = { id, n: libero(n), p: pw ? 0 : r.pagine || 0, data: Date.now(), c, size: blob.size, copertina: pw ? null : r.copertina || null }; // i protetti non lasciano in giro la copertina
  await AR.salvaDoc(d, blob); if (fonti) await AR.salvaVario("f:" + id, fonti).catch(() => {}); if (pw) sett.set(id, pw); A.docs.unshift(d); elenchi(); OCR.controlla(); return d;
};
let inCartella = ""; // si riempie solo quando l'importazione parte da una cartella
async function importaPdf(file) { let ult, n = 0; const c = inCartella; inCartella = ""; nota("Importo"); for (const f of file) try { ult = await A.aggiungiPdf(f.name.replace(/\.pdf$/i, "") || "Documento", new Blob([await f.arrayBuffer()], { type: "application/pdf" }), { c }); n++; } catch (e) { nota(`${f.name}: ${e.message}`); await new Promise((r) => setTimeout(r, 1500)); } if (c && n) apriCartella(c); else if (n === 1) apriDoc(ult); else if (n) { ui.vai("sal"); nota(n + " documenti importati"); } }
A.fotoInPdf = async (lista) => { // una foto per pagina, in un solo documento
  nota("Preparo le foto"); const l = []; for (const f of lista) try { const m = await createImageBitmap(f), k = Math.min(1, 3508 / Math.max(m.width, m.height)), c = document.createElement("canvas"); c.width = m.width * k; c.height = m.height * k; c.getContext("2d").drawImage(m, 0, 0, c.width, c.height); m.close(); l.push(await new Promise((z) => c.toBlob(z, "image/jpeg", 0.88))); c.width = c.height = 0; } catch { nota(`${f.name}: non riesco ad aprirla`); }
  return l.length ? [await A.aggiungiPdf("Foto", await chiedi("pdf", "pdfDaFoto", [l, true]))] : [];
};
let suFoto; A.scegliFoto = (f) => { suFoto = f; $("#ffoto").click(); };
const scelta = (id, f) => ($(id).onchange = (e) => { const l = [...e.target.files]; e.target.value = ""; if (l.length) f(l); });
// Lo stesso foglio "Importa" serve la Home e gli strumenti: con `poi` il documento nuovo torna allo strumento.
let ritorno = null; // foto partite da uno strumento: dopo il salvataggio si torna lì
ui.entra.home = () => { ritorno = null; };
// Un solo selettore per PDF e foto: il menu è quello di iOS, e il tipo di file dice cosa farne.
let chiede; // lo strumento che aspetta il documento (vuoto: si importa dalla Home)
A.importa = (poi) => { chiede = poi; $("#ftutto").click(); }; // il foglio resta aperto sotto il menu di iOS: si chiude solo a file scelti
async function importaTutto(file) {
  chiudi(); const poi = chiede, ePdf = (f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name), pdf = file.filter(ePdf), foto = file.filter((f) => !ePdf(f));
  if (!poi && !foto.length) { inCartella = ""; return importaPdf(pdf); }
  const nuovi = []; for (const f of pdf) try { nuovi.push(await A.aggiungiPdf(f.name.replace(/\.pdf$/i, "") || "Documento", new Blob([await f.arrayBuffer()], { type: "application/pdf" }))); } catch (e) { nota(`${f.name}: ${e.message}`); }
  if (!foto.length) return poi(nuovi);
  ritorno = poi ? { poi, via: [...ui.via], prima: nuovi } : null; importaFoto(foto);
}
scelta("#fpdf", importaPdf); scelta("#ftutto", importaTutto); scelta("#ffoto", (l) => suFoto(l)); scelta("#fzip", ripristina); scelta("#fuff", ([f]) => suUfficio(f));
/* ---- lettore ---- */
let doc, file, giroL = 0, zoom = 1, oss, pagine = 0, cerco = null; // cerco: { q, da, l: [{ i, r }], k }
async function apriDoc(d, q, da = 0) { doc = d; file = null; cerco = q ? { q, da, l: [], k: 0 } : null; ui.vai("ed"); mostraDoc(); }
const titolo = () => { $("#edt").innerHTML = esc(doc.n) + u("matita"); };
$("#edt").onclick = () => rinominaDoc(doc);
let suUfficio; A.scegliUfficio = (est, f) => { suUfficio = f; $("#fuff").accept = est + (est === ".docx" ? ",application/vnd.openxmlformats-officedocument.wordprocessingml.document" : ",application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"); $("#fuff").click(); }; A.testoLetto = (d) => OCR.testoDoc(d); A.inPausa = OCR.inPausa;
A.leggiTesto = (d, modo, avanza) => { let v = 1; const giro = () => { if (!v) return; const l = OCR.inCorso(d); if (l) avanza(l); setTimeout(giro, 300); }; giro(); return OCR.leggi(d, modo).finally(() => (v = 0)); };
A.testoIntero = (r) => { const t = r ? OCR.conAggiunte(r) : []; return t.join("").trim() ? t.map((x, i) => (t.length > 1 ? `Pagina ${i + 1}\n\n${x}` : x)).join("\n\n\n") : ""; };
A.riscritto = (d, blob) => { if (d === doc && file) file = new File([blob], nomeFile(d.n) + ".pdf", { type: "application/pdf" }); riletto(d).catch(() => {}); };
/** Il file di un documento è cambiato (annotazioni): peso, copertina, elenco e lettore. */
A.sostituisci = async (d, blob) => {
  if (!A.docs.includes(d)) return; const r = await chiedi("pdf", "info", [blob]).catch(() => ({})); d.size = blob.size; if (r.copertina) d.copertina = r.copertina;
  await AR.salvaDoc(d, blob); if (cop.has(d.id)) { URL.revokeObjectURL(cop.get(d.id)); cop.delete(d.id); } elenchi(); if (d === doc && ui.qui === "ed") mostraDoc();
};
/** Riga sotto il titolo: pagine, peso e a che punto è la lettura del testo. */
function stato() {
  if (doc && pagine && ui.qui === "ed") { const l = OCR.inCorso(doc), r = OCR.testoDoc(doc); $("#eds").textContent = `${pag(pagine)}, ${peso(doc.size)}` + (l ? (l.i || l.n > 1 ? `. Leggo il testo: ${l.i + 1} di ${l.n}` : ". Leggo il testo") : !r || r.m === "pdf" ? "" : r.m === "errore" ? ". Testo non letto" : r.t.join("").trim() ? ". Testo riconosciuto" : ". Nessun testo trovato"); }
  const n = OCR.attesi(); $("#leggis").textContent = !OCR.attiva() ? "Solo quando lo chiedi tu" : n ? (n === 1 ? "1 documento da leggere" : n + " documenti da leggere") : "Tutto letto"; $("#autoleggi").setAttribute("aria-checked", OCR.attiva());
}
$("#autoleggi").onclick = () => { mem.set("leggi", !OCR.attiva()); OCR.attiva() ? OCR.controlla() : OCR.ferma(); stato(); };
/** Cerca dentro il documento aperto e porta al primo punto trovato. */
async function trovaNelDoc(io) {
  const c = cerco; if (!c) return; const r = OCR.testoDoc(doc); $("#trova").hidden = false; $("#trovat").textContent = "Cerco";
  const ordine = Array.from({ length: pagine }, (_, i) => (i + c.da) % pagine); // dalla pagina richiesta in poi
  for (const i of ordine) { if (r?.t.length && !OCR.conAggiunte(r)[i]?.trim()) continue; const l = await chiedi("pdf", "trova", [i, c.q]).catch(() => []); if (io !== giroL || cerco !== c) return; for (const x of l) c.l.push({ i, r: x }); const el = $(`#fogli .pg[data-i="${i}"]`); if (el && l.length) segnaTrovati(el); if (l.length && c.l.length === l.length) vaiA(0); }
  c.l.sort((a, b) => a.i - b.i); c.k = Math.max(0, c.l.findIndex((x) => x.i >= c.da)); if (c.l.length) vaiA(c.k); else $("#trovat").textContent = r?.solo ? "Pagina " + (c.da + 1) : "Non trovato";
}
function segnaTrovati(el) { el.querySelectorAll(".tro").forEach((x) => x.remove()); if (!cerco) return; cerco.l.forEach((x, k) => { if (x.i === +el.dataset.i) for (const q of x.r) { const s = document.createElement("i"); s.className = "tro" + (k === cerco.k ? " qui" : ""); s.style.cssText = `left:${q.x * 100}%;top:${q.y * 100}%;width:${q.w * 100}%;height:${q.h * 100}%`; el.append(s); } }); }
function vaiA(k) { const l = cerco.l; cerco.k = (k + l.length) % l.length; const x = l[cerco.k]; $("#trovat").textContent = `${cerco.k + 1} di ${l.length}`; $$("#fogli .pg").forEach((p) => p.querySelector(".tro") && segnaTrovati(p)); const el = $(`#fogli .pg[data-i="${x.i}"]`); segnaTrovati(el); const r = el.getBoundingClientRect(); $("#ed").scrollTop += r.top + x.r[0].y * r.height - innerHeight * 0.4; }
$("#trovasu").onclick = () => cerco?.l.length && vaiA(cerco.k - 1); $("#trovagiu").onclick = () => cerco?.l.length && vaiA(cerco.k + 1);
$("#trovax").onclick = () => { cerco = null; $("#trova").hidden = true; $$("#fogli .tro").forEach((x) => x.remove()); };
async function mostraDoc() {
  $("#trova").hidden = true; pagine = 0;
  const io = ++giroL; zoom = 1; $("#ed").classList.remove("zoomato"); oss?.disconnect(); titolo(); $("#eds").innerHTML = '<span class="attesa"></span>Apro il documento'; $("#fogli").innerHTML = "";
  try {
    const blob = await AR.leggiFile(doc.id); if (io !== giroL) return; file = new File([blob], nomeFile(doc.n) + ".pdf", { type: "application/pdf" });
    const m = await conPw(doc, (pw) => chiedi("pdf", "leggi", [blob, pw])); if (io !== giroL) return; if (!m) { $("#eds").textContent = "Serve la password per leggerlo"; $("#fogli").innerHTML = '<button class="lastra grande" id="riprova">Scrivi la password</button>'; $("#riprova").onclick = mostraDoc; return; }
    pagine = m.length; stato(); $("#fogli").innerHTML = m.map(([w, h], i) => `<div class="pg" data-i="${i}" style="aspect-ratio:${w}/${h}"></div>`).join("");
    oss = new IntersectionObserver((v) => v.forEach((z) => (z.isIntersecting ? dipingi(z.target, io) : (z.target.dataset.l = "", z.target.replaceChildren()))), { root: $("#ed"), rootMargin: "120% 0px" }); $$("#fogli .pg").forEach((p) => oss.observe(p)); if (cerco) { cerco.l = []; trovaNelDoc(io); }
  } catch (e) { if (io === giroL) { $("#eds").textContent = "Non si apre: " + e.message; } }
}
async function dipingi(el, io) {
  const l = Math.min(3000, Math.round(el.clientWidth * Math.min(3, devicePixelRatio))); if (el.dataset.l === String(l)) return; el.dataset.l = l;
  try { const { b } = await chiedi("pdf", "pagina", [+el.dataset.i, l]); if (io !== giroL || el.dataset.l !== String(l)) return b.close(); const c = document.createElement("canvas"); c.width = b.width; c.height = b.height; c.getContext("2d").drawImage(b, 0, 0); b.close(); el.replaceChildren(c); if (cerco) segnaTrovati(el); } catch { el.dataset.l = ""; }
}
let tocco = 0, tx, ty;
$("#fogli").addEventListener("pointerup", (e) => { const p = e.target.closest(".pg"); if (!p) return; const t = performance.now(); if (t - tocco < 320 && Math.hypot(e.clientX - tx, e.clientY - ty) < 30) { tocco = 0; const r = p.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height; zoom = zoom === 1 ? 2.4 : 1; $("#ed").classList.toggle("zoomato", zoom > 1); $$("#fogli .pg").forEach((x) => (x.style.width = zoom * 100 + "%")); const q = p.getBoundingClientRect(); $("#ed").scrollTop += q.top + fy * q.height - e.clientY; $("#fogli").scrollLeft = zoom > 1 ? fx * q.width - $("#fogli").clientWidth / 2 : 0; $$("#fogli .pg").forEach((x) => { if (x.firstChild) dipingi(x, giroL); }); } else { tocco = t; tx = e.clientX; ty = e.clientY; } });
A.paginaAperta = (d) => (d === doc ? A.ultimaPagina || 0 : 0);
const paginaVista = () => { const m = $("#ed").getBoundingClientRect(), y = m.top + m.height / 2; return Math.max(0, $$("#fogli .pg").findIndex((p) => p.getBoundingClientRect().bottom > y)); };
const segnaQui = (modo) => { if (!file) return nota("Aspetta che il documento si apra"); A.ultimaPagina = paginaVista(); segna(doc, modo); };
A.segna = (d, modo) => { A.ultimaPagina = 0; segna(d, modo); }; A.apriDoc = (d) => apriDoc(d);
const firmaQui = () => { if (!file) return nota("Aspetta che il documento si apra"); firmaPdf(doc, 0, (n) => { apriDoc(n); nota("Salvata la copia firmata"); }); };
$("#invia").onclick = () => (file ? condividi([file]) : nota("Aspetta che il documento si apra"));
/* ---- fogli ---- */
const griglia = (l) => l.map((n) => `<button data-t="${n}">${ic(T[n].c, T[n].i)}<span>${n}</span></button>`).join("");
const F = {
  ...azioniScanner,
  importa: () => A.importa(),
  annota: () => segnaQui("annota"),
  scegli() { const dis = () => { $("#cont").textContent = `${otto.length} di 8 scelti`; $$("#fb [data-s]").forEach((b) => b.setAttribute("aria-pressed", otto.includes(b.dataset.s))); }; apri("Scegli 8 strumenti", `<p class="nota2" id="cont"></p>` + CAT.map(([n, c, v]) => `<div class="gruppo">${n}</div><div class="lastra lista voci">${v.map((x) => `<button class="voce" data-s="${x[0]}">${ic(c, x[1])}<div><b>${x[0]}</b></div><span class="tic">${u("ok")}</span></button>`).join("")}</div>`).join(""), (f) => { dis(); f.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { const n = b.dataset.s; if (otto.includes(n)) otto = otto.filter((x) => x !== n); else if (otto.length >= 8) return nota("Sono già 8: togline uno prima"); else otto.push(n); mem.set("otto", otto); disOtto(); dis(); })); }); },
  cerca() { apri("Cerca", `<input class="scrivi" id="cq" type="search" placeholder="Nomi, testo, strumenti" aria-label="Cerca in documenti e strumenti"><div id="cr" style="margin-top:16px"></div>`, () => {
    const f = () => {
      const v = $("#cq").value.trim(), q = v.toLowerCase(), k = piatto(v).s, d = A.docs.filter((x) => piatto(x.n).s.includes(k)).slice(0, q ? 30 : 3), t = q ? Object.values(T).filter((x) => x.n.toLowerCase().includes(q)) : [], dentro = OCR.cercaTesti(v), n = OCR.attesi();
      const riga = ({ d: x, pag: p, prima, trovato, dopo }) => A.rigaDoc(x).replace("<button ", `<button data-q="${esc(v)}" data-pg="${p[0]}" `).replace(/<span>.*?<\/span>/, `<span class="est">${esc(prima)}<mark>${esc(trovato)}</mark>${esc(dopo)}</span><span>${p.length === 1 ? "Pagina " + (p[0] + 1) : `In ${p.length} pagine, dalla ${p[0] + 1}`}</span>`);
      $("#cr").innerHTML = (d.length ? `<div class="lastra el">${d.map((x) => A.rigaDoc(x)).join("")}</div>` : "") + (dentro.length ? `<div class="gruppo">Nel testo</div><div class="lastra el" id="neltesto">${dentro.slice(0, 50).map(riga).join("")}</div>${dentro.length > 50 ? `<p class="nota2">Altri ${dentro.length - 50} documenti: scrivi qualcosa di più preciso.</p>` : ""}` : "") + (t.length ? `<div class="gruppo">Strumenti</div><div class="lastra lista voci">${t.map((x) => voce(x.c, x.i, x.n, x.cn, `data-t="${x.n}"`)).join("")}</div>` : "") + (q && !d.length && !dentro.length && !t.length ? '<p class="vuoto">Nessun risultato.</p>' : q || d.length ? "" : '<p class="vuoto">Scrivi cosa cerchi.</p>') + (q && n ? `<p class="nota2">${n === 1 ? "1 documento è ancora da leggere" : n + " documenti sono ancora da leggere"}: potrebbe mancare qualcosa.</p>` : "");
    };
    f(); let at; $("#cq").oninput = () => { clearTimeout(at); at = setTimeout(f, 120); }; $("#cq").focus(); }); },
  cartella: () => nuovaCartella(),
  cestino: () => apriCestino(),
  usa: () => apri("Strumenti", CAT.map(([n, , v]) => { const l = v.map((x) => x[0]).filter((x) => T[x].o.includes("doc") || T[x].o.includes("due")); return `<div class="gruppo">${n}</div><div class="lastra otto">${griglia(l).replace(/data-t=/g, "data-td=")}</div>`; }).join("")),
  azioni: () => apri("Documento", `<div class="lastra lista voci">${voce("b", "cerca", "Cerca nel documento", "", 'id="z4"')}${voce("a", "leggi", "Testo", "Copia, esporta o rileggi", 'id="z5"')}${doc.nuovo ? voce("b", "matita", "Modifica il testo", "", 'id="z8"') + voce("a", "testo", "Esporta in .md", "", 'id="z9"') : ""}${voce("i", "evid", "Annota", "Evidenzia, disegna, scrivi", 'id="z6"')}${voce("r", "oscura", "Oscura", "Cancella davvero i dati riservati", 'id="z7"')}${doc.osc ? voce("v", "undo", "Ripristina parti oscurate", "Scegli cosa scoprire", 'id="z0"') : ""}${voce("i", "matita", "Rinomina", "", 'id="z1"')}${voce("a", "cart", "Sposta in una cartella", doc.c ? "Ora in " + esc(doc.c) : "", 'id="z2"')}${voce("r", "cestino", "Elimina", "", 'id="z3"')}</div>`, () => {
    $("#z4").onclick = () => chiedi1("Cerca nel documento", cerco?.q || "", "Cerca", (q) => { cerco = { q, da: 0, l: [], k: 0 }; $$("#fogli .tro").forEach((x) => x.remove()); if (pagine) trovaNelDoc(giroL); });
    $("#z5").onclick = () => foglioTesto(doc);
    if (doc.nuovo) { $("#z8").onclick = () => { chiudi(); scrivi(doc); }; $("#z9").onclick = () => esportaMd(doc); }
    $("#z6").onclick = () => { chiudi(); segnaQui("annota"); };
    $("#z7").onclick = () => { chiudi(); segnaQui("oscura"); };
    if (doc.osc) $("#z0").onclick = () => { chiudi(); scopriParti(doc); };
    $("#z1").onclick = () => rinominaDoc(doc);
    $("#z2").onclick = () => apri("Sposta in", `<div class="lastra lista voci">${A.cart.map((c) => voce(c.c, "cart", esc(c.nome), "", `data-m2="${esc(c.nome)}"`)).join("")}${voce("t", "x", "Nessuna cartella", "", 'data-m2=""')}</div><button class="lastra grande" data-f="cartella">Nuova cartella</button>`, (g) => g.querySelectorAll("[data-m2]").forEach((z) => (z.onclick = () => { chiudi(); mettiIn(doc, z.dataset.m2); })));
    $("#z3").onclick = () => { chiudi(); ui.indietro(); if (ui.qui === "ed") ui.vai("home"); eliminaDoc(doc); };
  }),
};
/** Il testo di un documento, con copia, esportazione e rilettura precisa. */
function foglioTesto(d) {
  if (!d.p) return nota("Il documento è protetto: togli prima la password con Sblocca");
  apri("Testo", '<div id="ft"></div><button class="lastra grande" id="rileggi"></button>', () => {
    const dis = () => { if (!$("#ft")) return; const r = OCR.testoDoc(d), l = OCR.inCorso(d), t = A.testoIntero(r), b = $("#rileggi"); b.textContent = !r || r.m === "errore" || !t ? "Leggi il testo adesso" : "Rileggi con più precisione"; b.hidden = !!l || r?.m === "pdf" || (r?.m === "preciso" && !!t);
      if (l) { $("#ft").innerHTML = `<div class="lastra campo"><b style="margin:0" id="ftl"><span class="attesa"></span>Leggo la pagina ${l.i + 1} di ${l.n}</b></div>`; return setTimeout(dis, 400); }
      if (t) mostraTesto($("#ft"), d, t, r.m === "preciso" ? "Lettura precisa" : r.solo ? "Il PDF è firmato o ha limiti di modifica: il testo resta solo nell'app" : "", !r.solo); else $("#ft").innerHTML = `<p class="nota2">${r?.m === "errore" ? "La lettura non è riuscita: " + esc(r.e || "errore") + "." : r ? "In queste pagine non ho trovato testo." : "Il testo non è ancora stato letto."}</p>`; };
    $("#rileggi").onclick = () => { const r = OCR.testoDoc(d); OCR.leggi(d, r && r.m !== "errore" ? "preciso" : "leggero").catch((e) => nota("Lettura non riuscita: " + e.message)); dis(); }; dis();
  });
}
/* ---- azioni su documenti e cartelle, uguali da ogni punto dell'app ---- */
let cartAperta = ""; // cartella aperta nel foglio in basso, per tornarci dopo un'azione
const nelFoglio = () => ($("#fb").classList.contains("on") && $("#fb [data-cartella]") ? cartAperta : null);
function rinominaDoc(d) { const c = nelFoglio(); chiedi1("Rinomina", d.n, "Rinomina", async (n) => { d.n = n; await AR.cambiaDoc(d); elenchi(); if (d === doc) { titolo(); if (file) file = new File([file], nomeFile(n) + ".pdf", { type: file.type }); } if (c !== null) apriCartella(c); }); $("#nm").select(); }
async function mettiIn(d, c) { const prima = d.c; d.c = c; await AR.cambiaDoc(d); elenchi(); nota(c ? "Spostato in " + c : "Tolto dalla cartella", async () => { d.c = prima; await AR.cambiaDoc(d); elenchi(); }); }
// Eliminare sposta in «Eliminati di recente» per 7 giorni: file, testo e annotazioni restano dove sono.
const GIORNI = 7, DURATA = GIORNI * 864e5;
let cestino = [];
async function cancellaPerSempre(l) { $("#annullo").classList.remove("on"); // dopo «per sempre» non resta niente da annullare
  for (const d of l) { await AR.eliminaDoc(d.id); OCR.dimentica(d.id); cestino = cestino.filter((x) => x !== d); A.docs = A.docs.filter((x) => x !== d); } }
const scaduti = () => cancellaPerSempre(cestino.filter((d) => Date.now() - d.via > DURATA)).catch(() => {});
async function ripristinaDoc(l) {
  for (const d of l) {
    await AR.butta(d.id); delete d.via; cestino = cestino.filter((x) => x !== d);
    const nome = libero(d.n), c = A.cart.some((x) => x.nome === d.c) ? d.c : "", cambiato = nome !== d.n || c !== (d.c || ""); d.n = nome; d.c = c;
    A.docs.push(d); if (cambiato) await AR.cambiaDoc(d).catch(() => {});
  }
  A.docs.sort((a, b) => b.data - a.data); elenchi(); OCR.controlla();
}
async function eliminaDoc(d) {
  const c = nelFoglio(), ora_ = Date.now();
  try { await AR.butta(d.id, ora_); } catch (e) { return nota("Non eliminato: " + e.message); }
  d.via = ora_; cestino.push(d); A.docs.splice(A.docs.indexOf(d), 1); elenchi(); if (c !== null) apriCartella(c);
  nota("Eliminato", async () => {
    if (!cestino.includes(d)) return;
    try { await ripristinaDoc([d]); } catch (e) { return nota("Non ripristinato: " + e.message); }
    if (c !== null && nelFoglio() === c) apriCartella(c);
  });
}
const restano = (d) => { const g = Math.max(1, Math.ceil((d.via + DURATA - Date.now()) / 864e5)); return g === 1 ? "Sparisce entro un giorno" : `Sparisce tra ${g} giorni`; };
function conferma(titolo_, testo, si, fai) {
  apri(titolo_, `<p class="nota2">${testo}</p><button class="pieno grande rosso" id="csi">${si}</button><button class="lastra grande" id="cno" style="margin-top:12px">Annulla</button>`, () => { $("#cno").onclick = apriCestino; $("#csi").onclick = async () => { try { await fai(); } catch (e) { nota("Non riuscito: " + e.message); } elenchi(); apriCestino(); }; });
}
async function apriCestino() {
  await scaduti(); const l = [...cestino].sort((a, b) => b.via - a.via);
  apri("Eliminati di recente", l.length ? `<p class="nota2">Restano qui ${GIORNI} giorni, poi vengono cancellati per sempre.</p><div class="lastra el">${l.map((d) => `<div class="cest"><div><b>${esc(d.n)}</b><small>${restano(d)}</small></div><button class="lastra" data-rip="${d.id}">Ripristina</button><button class="lastra rossa" data-canc="${d.id}" aria-label="Elimina per sempre ${esc(d.n)}">${u("cestino")}</button></div>`).join("")}</div><button class="pieno grande rosso" id="svuota">Svuota tutto</button>` : '<p class="vuoto">Non c\'è niente.</p>', (f) => {
    const trova = (id) => cestino.find((d) => d.id === id);
    f.querySelectorAll("[data-rip]").forEach((b) => (b.onclick = async () => { const d = trova(b.dataset.rip); if (!d) return; try { await ripristinaDoc([d]); nota("Ripristinato"); } catch (e) { return nota("Non ripristinato: " + e.message); } apriCestino(); }));
    f.querySelectorAll("[data-canc]").forEach((b) => (b.onclick = () => { const d = trova(b.dataset.canc); if (d) conferma("Eliminare per sempre?", `${esc(d.n)} non si potrà più recuperare.`, "Elimina per sempre", () => cancellaPerSempre([d])); }));
    const s = $("#svuota"); if (s) s.onclick = () => conferma("Svuotare tutto?", l.length === 1 ? "Il documento non si potrà più recuperare." : `I ${l.length} documenti non si potranno più recuperare.`, "Svuota tutto", () => cancellaPerSempre(l));
  });
}
const esiste = (n, tranne) => A.cart.some((c) => c.nome !== tranne && c.nome.toLowerCase() === n.toLowerCase());
function nuovaCartella(d) { chiedi1("Nuova cartella", "", "Crea", async (n) => { if (n === "+" || esiste(n)) return nota(n === "+" ? "Scegli un altro nome" : "Questa cartella esiste già"); const c = { nome: n, c: "abvitr"[A.cart.length % 6], quando: Date.now() }; await AR.salvaCartella(c); A.cart.push(c); elenchi(); d ? mettiIn(d, n) : nota("Cartella creata"); }); }
function rinominaCartella(v) { chiedi1("Rinomina la cartella", v, "Rinomina", async (n) => { if (n === v) return; if (n === "+" || esiste(n, v)) return nota("Questo nome non si può usare"); const c = A.cart.find((x) => x.nome === v); await AR.salvaCartella({ ...c, nome: n }); for (const d of A.docs) if (d.c === v) { d.c = n; await AR.cambiaDoc(d); } await AR.eliminaCartella(v); c.nome = n; elenchi(); nota("Cartella rinominata"); }); $("#nm").select(); }
async function eliminaCartella(n) { const c = A.cart.find((x) => x.nome === n), l = A.docs.filter((d) => d.c === n); for (const d of l) { d.c = ""; await AR.cambiaDoc(d); } await AR.eliminaCartella(n); A.cart = A.cart.filter((x) => x !== c); elenchi(); chiudi(); nota(l.length ? "Cartella eliminata, documenti conservati" : "Cartella eliminata", async () => { await AR.salvaCartella(c); A.cart.push(c); A.cart.sort((a, b) => a.quando - b.quando); for (const d of l) { d.c = n; await AR.cambiaDoc(d); } elenchi(); }); }
function apriCartella(n) { cartAperta = n; const l = A.docs.filter((x) => x.c === n); apri(esc(n), `<div data-cartella>${l.length ? `<div class="lastra el">${l.map(rigaMobile).join("")}</div>` : '<p class="vuoto">Cartella vuota. Tocca + per aggiungere documenti.</p>'}</div>`, () => ($("#piuc").onclick = () => riempi(n)), `<button class="tondo lastra" id="piuc" aria-label="Aggiungi documenti">${u("piu")}</button>`); }
function riempi(n) {
  const l = A.docs.filter((d) => d.c !== n), sc = new Set();
  apri("Aggiungi a " + esc(n), `<div class="lastra lista voci">${voce("r", "pdf", "Importa un PDF qui", "Dall'app File", 'id="iq"')}</div>${l.length ? `<div class="gruppo">Già nell'app</div><div class="lastra lista voci">${l.map((d) => `<button class="voce" data-k="${d.id}" aria-pressed="false">${ic("b", d.p ? "pdf" : "lucch")}<div><b>${esc(d.n)}</b><small>${d.c ? "Ora in " + esc(d.c) : quando(d.data)}</small></div><span class="tic">${u("ok")}</span></button>`).join("")}</div>` : ""}<button class="pieno grande" id="agg2" disabled>Aggiungi</button>`, (f) => {
    $("#iq").onclick = () => { inCartella = n; chiudi(); $("#fpdf").click(); };
    f.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { const k = b.dataset.k; sc.has(k) ? sc.delete(k) : sc.add(k); b.setAttribute("aria-pressed", sc.has(k)); $("#agg2").disabled = !sc.size; $("#agg2").textContent = sc.size > 1 ? `Aggiungi ${sc.size} documenti` : "Aggiungi"; }));
    $("#agg2").onclick = async () => { for (const d of l) if (sc.has(d.id)) { d.c = n; await AR.cambiaDoc(d); } elenchi(); apriCartella(n); };
  });
}
/* ---- strumenti ---- */
const cat = (q) => {
  const h = CAT.map(([n, c, v], i) => { const f = v.filter((x) => x[0].toLowerCase().includes(q)); if (!f.length) return ""; if (!q && !i) return `<div class="lastra el largo"><header><h2>${n}</h2></header><div class="otto">${griglia(f.map((x) => x[0]))}</div></div>`; return `<div class="lastra el"><header><h2>${n}</h2></header>${f.map((x) => `<button data-t="${x[0]}">${ic(c, x[1])}<span>${x[0]}</span></button>`).join("")}</div>`; }).join("");
  $("#cat").innerHTML = h; $("#vuoto").hidden = !!h;
};
$("#q").oninput = (e) => cat(e.target.value.trim().toLowerCase());
let otto = mem.get("otto", PREDEFINITI).filter((n) => T[n]); const disOtto = () => ($("#otto").innerHTML = griglia(otto) || '<p class="vuoto" style="grid-column:1/-1">Tocca Scegli per aggiungere i tuoi strumenti.</p>');
sposta($("#otto"), (k) => { otto = k.map((b) => b.dataset.t); mem.set("otto", otto); });
/* ---- impostazioni ---- */
const luce = (k) => { $("#app").dataset.luce = k; $$("button[data-luce]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.luce === k)); mem.set("luce", k); self.__tema(); };
$$("button[data-luce]").forEach((b) => (b.onclick = () => luce(b.dataset.luce))); luce(mem.get("luce", "alba"));
const modo = (k) => { $$("button[data-modo]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.modo === k)); mem.set("modo", k); self.__tema(); };
$$("button[data-modo]").forEach((b) => (b.onclick = () => modo(b.dataset.modo))); modo(mem.get("modo", "chiaro"));
const MOTORI = ["mupdf-wasm.wasm", "opencv.js", "foglio.bin", "onest.woff2", "modelli/PP-OCRv6_tiny_det.ort", "modelli/PP-OCRv6_tiny_rec.ort", "modelli/ppocrv6_tiny_dict.txt", "tess/worker.min.js", "tess/tesseract-core-simd-lstm.wasm.js", "tess/ita.traineddata.gz", "ort/ort-wasm-simd-threaded.wasm", "ort/ort-wasm-simd-threaded.mjs", ...FILE.map((n) => `office/${n}.ttf`)].map((f) => new URL("vendor/" + f, document.baseURI).href);
async function rete(scarica) {
  try { if (!navigator.serviceWorker?.controller) { $("#retes").textContent = "Chiudi e riapri l'app una volta"; $("#retee").textContent = ""; return; } const c = await caches.open("slab-motori-1"); let man = 0; for (const m of MOTORI) if (!(await c.match(m))) { if (scarica) { $("#retee").textContent = "Scarico"; await (await fetch(m)).arrayBuffer(); if (!(await c.match(m))) man++; } else man++; }
    $("#retee").textContent = man ? "Scarica" : "Pronto"; $("#retee").className = man ? "" : "ok"; $("#retes").textContent = man ? "Mancano alcuni componenti" : "Tutto già sul telefono"; } catch { $("#retee").textContent = "Riprova"; $("#retes").textContent = "Serve la rete per completare"; }
}
$("#rete").onclick = () => rete(true);
ui.entra.imp = async () => { rete(); stato(); $("#copias").textContent = mem.get("copia") ? "Ultima: " + quando(mem.get("copia")) : "Mai fatta"; const q = await navigator.storage?.estimate?.().catch(() => 0), n = A.docs.reduce((a, d) => a + d.size, 0), k = q ? Math.min(1, q.usage / q.quota) : 0; $("#usato").textContent = q ? `${peso(q.usage)} su ${peso(q.quota)}` : peso(n); $("#quanti").textContent = `${A.docs.length === 1 ? "1 documento" : A.docs.length + " documenti"}, ${n ? peso(n) : "0 KB"}. Solo su questo iPhone`; $("#perc").textContent = k > 0 && k < 0.01 ? "<1%" : Math.round(k * 100) + "%"; $("#arco").setAttribute("stroke-dasharray", `${Math.max(k ? 2 : 0, k * 276.5)} 277`); };
$("#copia").onclick = async (e) => { const b = e.currentTarget, em = b.querySelector("em"); if (b.disabled) return; const firme = (await AR.leggiVario("firme").catch(() => 0)) || []; if (!A.docs.length && !firme.length && !(await AR.leggiVario("cert").catch(() => 0)) && !(await AR.chiaviVarie("ff:")).length) return nota("Non c'è ancora niente da copiare"); b.disabled = true; em.textContent = "Preparo";
  try { const { Zip, ZipPassThrough, strToU8 } = await import("fflate"), parti = []; let er; const z = new Zip((x, d) => (x ? (er = x) : parti.push(d))), metti = (n, by) => { const f = new ZipPassThrough(n); z.add(f); f.push(by, true); if (er) throw er; }; const cert = await AR.leggiVario("cert").catch(() => 0); if (cert) metti("certificato.p12", cert.p12); for (const [i, x] of firme.entries()) metti(`firme/${i}.png`, new Uint8Array(await x.blob.arrayBuffer())); const font = await CF.perCopia(metti); metti("slabpdf.json", strToU8(JSON.stringify({ v: 1, font, firme: firme.map(({ id, nome }) => ({ id, nome })), cartelle: A.cart, documenti: A.docs.map(({ copertina, ...d }) => d), oscurati: Object.fromEntries((await Promise.all(A.docs.filter((d) => d.osc).map(async (d) => [d.id, await AR.leggiVario("m:" + d.id)]))).filter((x) => x[1])), nuovi: Object.fromEntries((await Promise.all(A.docs.filter((d) => d.nuovo).map(async (d) => [d.id, await AR.leggiVario("n:" + d.id)]))).filter((x) => x[1])), ...(cert && { certificato: (({ p12, der, ...c }) => ({ ...c, der: [...der] }))(cert) }) }))); for (const d of A.docs) metti(`documenti/${d.id}.pdf`, new Uint8Array(await (await AR.leggiFile(d.id)).arrayBuffer())); z.end();
    const f = new File(parti, `OmniPDF copia ${new Date().toISOString().slice(0, 10)}.zip`, { type: "application/zip" }); apri("Copia pronta", `<p class="nota2">${A.docs.length === 1 ? "1 documento" : A.docs.length + " documenti"}${firme.length ? `, ${firme.length === 1 ? "1 firma" : firme.length + " firme"}` : ""}, ${peso(f.size)}. Salvala nell'app File o su un altro dispositivo.</p><button class="pieno grande" id="sc">Salva la copia</button>`, () => ($("#sc").onclick = async () => { if (await condividi([f])) { mem.set("copia", Date.now()); $("#copias").textContent = "Ultima: " + quando(Date.now()); chiudi(); } })); } catch (x) { nota("Copia non riuscita: " + x.message); } finally { b.disabled = false; em.textContent = "Prepara"; } };
$("#ripr").onclick = () => $("#fzip").click();
/** I segni di una copia di sicurezza: solo numeri e testi, niente altro. */
const segniBuoni = (l) => l.map((p) => (Array.isArray(p) ? p : []).map((o) => ({ ...(o.r ? { r: o.r.slice(0, 4).map(Number) } : { l: (o.l || []).map((t) => t.map((q) => [+q[0], +q[1]])), s: +o.s }), ...(o.txt && { txt: String(o.txt), tipo: String(o.tipo) }), ...(o.g && { g: String(o.g) }) })));
async function ripristina([f]) { nota("Leggo la copia"); try { const { unzipSync, strFromU8 } = await import("fflate"), z = unzipSync(new Uint8Array(await f.arrayBuffer())); if (!z["slabpdf.json"]) throw new Error("non è una copia di OmniPDF"); const j = JSON.parse(strFromU8(z["slabpdf.json"])); let n = 0, no = 0; const cj = j.certificato, p12 = z["certificato.p12"]; if (cj && p12 && !(await AR.leggiVario("cert").catch(() => 0))) await AR.salvaVario("cert", { p12, der: new Uint8Array(cj.der), nome: String(cj.nome), emittente: String(cj.emittente), autofirmato: !!cj.autofirmato, scade: +cj.scade }); if (Array.isArray(j.firme)) { const mie = (await AR.leggiVario("firme").catch(() => 0)) || [], nuove = []; j.firme.forEach((x, i) => { const by = z[`firme/${i}.png`]; if (by && !mie.some((m) => m.id === x.id)) nuove.push({ id: String(x.id), nome: String(x.nome), blob: new Blob([by], { type: "image/png" }) }); }); if (nuove.length) await AR.salvaVario("firme", [...mie, ...nuove]); } if (Array.isArray(j.font)) await CF.daCopia(j.font, z); for (const c of j.cartelle) if (!A.cart.some((x) => x.nome === c.nome)) { const k = { nome: String(c.nome), c: "abvitr".includes(c.c) ? c.c : "a", quando: +c.quando || Date.now() }; await AR.salvaCartella(k); A.cart.push(k); }
    for (const d of j.documenti) { const by = z[`documenti/${d.id}.pdf`]; if (!/^[\w-]+$/.test(d.id) || A.docs.some((x) => x.id === d.id)) continue; const nel = cestino.find((x) => x.id === d.id); if (nel) { await ripristinaDoc([nel]); n++; continue; } if (!by) { no++; continue; } const blob = new Blob([by], { type: "application/pdf" }); let r = {}; try { r = await chiedi("pdf", "info", [blob]); } catch (e) { if (!/^PASSWORD/.test(e.message)) { no++; continue; } } const k = { id: d.id, n: String(d.n), p: r.pagine || 0, data: +d.data || Date.now(), c: String(d.c || ""), size: blob.size, copertina: r.copertina || null }, w = j.nuovi?.[d.id]; if (w) { k.nuovo = 1; await AR.salvaVario("n:" + d.id, { titolo: String(w.titolo), html: String(w.html), peso: blob.size }); } const os = j.oscurati?.[d.id]; if (os && Array.isArray(os.segni)) { k.osc = 1; await AR.salvaVario("m:" + d.id, { da: String(os.da), segni: segniBuoni(os.segni) }); } await AR.salvaDoc(k, blob); A.docs.push(k); n++; }
    A.docs.sort((a, b) => b.data - a.data); elenchi(); OCR.controlla(); ui.entra.imp(); nota(`${n} documenti ripristinati${no ? `, ${no} non leggibili` : ""}`); } catch (e) { nota("Ripristino non riuscito: " + e.message); } }
/* ---- aggiornamenti ---- */
let nuovo; const pronta = (r) => { nuovo = r.waiting; if (nuovo && navigator.serviceWorker.controller) { $("#agg em").textContent = "Aggiorna ora"; nota("Nuova versione pronta: la installi da Impostazioni"); } };
$("#agg").onclick = async () => { if (nuovo) return nuovo.postMessage("attiva"); const r = await navigator.serviceWorker?.getRegistration(); if (!r) return nota("Aggiornamenti non disponibili qui"); try { await r.update(); if (!r.installing && !r.waiting) nota("Hai già l'ultima versione"); else nota("Scarico la nuova versione"); } catch { nota("Serve la rete per controllare"); } };
async function lavoratore() { if (!("serviceWorker" in navigator)) return; let ric = !navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener("controllerchange", () => { if (ric) { ric = false; rete(true); return; } if (nuovo) location.reload(); }); const r = await navigator.serviceWorker.register("sw.js"); if (r.waiting) pronta(r); r.addEventListener("updatefound", () => { const w = r.installing; w?.addEventListener("statechange", () => { if (w.state === "installed") pronta(r); }); }); if (navigator.serviceWorker.controller) setTimeout(() => rete(true), 2500); }
/* ---- tocchi comuni ---- */
$("#velo").onclick = chiudi; tieniFermo(); scorri(ui); tiraGiu(ui, chiudi); ui.indica(ui.qui);
let preso, meta;
righe({
  rinomina: (k) => (k[0] === "d" ? rinominaDoc(A.docs.find((d) => d.id === k.slice(2)), true) : rinominaCartella(k.slice(2))),
  elimina: (k) => (k[0] === "d" ? eliminaDoc(A.docs.find((d) => d.id === k.slice(2)), true) : eliminaCartella(k.slice(2))),
  prendi(k) { preso = A.docs.find((d) => d.id === k.slice(2)); meta = null; $("#vassoio").innerHTML = `<p>Portalo su una cartella</p><div>${A.cart.filter((c) => c.nome !== preso.c).map((c) => `<span data-qui="${esc(c.nome)}">${ic(c.c, "cart")}${esc(c.nome)}</span>`).join("")}${preso.c ? `<span data-qui="">${ic("t", "x")}Nessuna</span>` : ""}<span data-qui="+">${ic("v", "piu")}Nuova</span></div>`; $("#vassoio").hidden = false; navigator.vibrate?.(10); },
  sopra(c) { if (c === meta) return; meta?.classList.remove("bersaglio"); meta = c; c?.classList.add("bersaglio"); },
  lascia(ok) { const m = meta, d = preso; m?.classList.remove("bersaglio"); meta = preso = null; $("#vassoio").hidden = true; if (!ok || !m) return; if (m.dataset.qui === "+") nuovaCartella(d); else if (m.dataset.qui === d.c) nota("È già in " + d.c); else mettiIn(d, m.dataset.qui); },
});
document.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const d = b.dataset; if ("chiudi" in d) return chiudi(); if (d.t) { chiudi(); return strumento(d.t); } if (d.td) { chiudi(); return d.td === "Firma" ? firmaQui() : d.td === "Annota" || d.td === "Oscura" ? segnaQui(d.td === "Annota" ? "annota" : "oscura") : strumento(d.td, [doc]); } if (d.doc !== undefined) { chiudi(); const x = A.docs.find((z) => z.id === d.doc); return x ? apriDoc(x, d.q, +d.pg || 0) : nota("Questo documento è stato eliminato"); } if (d.cart !== undefined) return apriCartella(d.cart); if (d.f) return F[d.f](); if ("indietro" in d) return ui.indietro(); if (d.vai) ui.vai(d.vai); });
ui.entra.ed = (t) => { if (t === 1 && doc) A.docs.includes(doc) ? mostraDoc() : ui.vai("home"); };
/* ---- avvio ---- */
CF.avviaFont(); A.apri = apriDoc; legaNuovo(A); $("#bnuovo").onclick = () => scrivi(); collega(A); collegaFirma(A); legaFirma(); legaConfronta(); collegaSegna(A); avviaSegna(); cat(""); disOtto();
(async () => {
  try { await AR.apriArchivio(); await CF.caricaMiei().catch(() => {}); A.docs = await AR.documenti(); const via = await AR.buttati();
    for (const d of A.docs) { const q = via.get(d.id) || d.via; if (q) d.via = q; if (d.via && !via.has(d.id)) await AR.butta(d.id, d.via).catch(() => {}); }
    cestino = A.docs.filter((d) => d.via); A.docs = A.docs.filter((d) => !d.via); await scaduti(); A.cart = await AR.cartelle(); if (!A.cart.length && !mem.get("nate")) { for (const [i, n] of ["Bollette", "Contratti", "Garanzie", "Manuali"].entries()) { const c = { nome: n, c: "abvi"[i], quando: i + 1 }; await AR.salvaCartella(c); A.cart.push(c); } mem.set("nate", 1); } elenchi();
    const n = await avviaScanner(async (nome, blob, fonti) => { const d = await A.aggiungiPdf(nome, blob, { fonti }); const r = ritorno; ritorno = null; if (r) { ui.via = r.via; ui.qui = "tool"; ui.esce.rev(); ui.qui = "rev"; ui.vai("tool", 1); r.poi([...r.prima, d]); } else { ui.via = []; ui.qui = "home"; ui.esce.rev(); apriDoc(d); } nota("Salvato"); });
    if (n) apri("Scansione da finire", `<p class="nota2">${n === 1 ? "C'è 1 pagina" : `Ci sono ${n} pagine`} non ancora salvate.</p><button class="pieno grande" id="rp">Continua</button><button class="lastra grande" id="rn" style="margin-top:12px">Elimina</button>`, () => { $("#rn").onclick = () => { chiudi(); F.scarta(); }; $("#rp").onclick = () => { chiudi(); F.riprendi(); }; });
  } catch (e) { elenchi(); apri("Archivio non disponibile", `<p class="nota2">I documenti non si possono salvare: ${esc(e.message)}. Chiudi e riapri l'app.</p>`); }
  OCR.avviaOcr(A, stato).then(stato).catch(() => {});
  lavoratore().catch(() => {});
})();
self.__slab = { ui, A, OCR, leggiFile: AR.leggiFile };
