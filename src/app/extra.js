// Ritocchi della scansione: vista grande, gomma magica e firme.
import { $, $$, ui, apri, chiudi, nota, chiedi1, u, esc } from "./ui.js";
import { chiedi } from "./motori.js"; import { zoomabile } from "./zoom.js";
import { leggiVario, salvaVario } from "./archivio.js";
let S; // lo scanner presta pagine e disegno
const tela = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const inBlob = (c, tipo = "image/png", q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("memoria finita"))), tipo, q));
/* ---- firme sulla pagina ----
   Posizione e larghezza in frazioni della pagina com'era girata quando la firma è stata messa (`g`). */
function posto(f, giro) {
  const d = (giro - f.g + 360) % 360, cx = f.x, cy = f.y;
  const [x, y] = d === 90 ? [1 - cy, cx] : d === 180 ? [1 - cx, 1 - cy] : d === 270 ? [cy, 1 - cx] : [cx, cy];
  return { x, y, d };
}
export async function disegnaFirme(c, p) {
  if (!p.firme?.length) return; const x = c.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); // la tela arriva con la rotazione ancora impostata
  for (const f of p.firme) {
    const b = await createImageBitmap(f.blob), { x: cx, y: cy, d } = posto(f, p.giro), w = f.w * (d % 180 ? c.height : c.width), h = (w * b.height) / b.width;
    x.save(); x.translate(cx * c.width, cy * c.height); x.rotate((d * Math.PI) / 180); x.drawImage(b, -w / 2, -h / 2, w, h); x.restore(); b.close();
  }
}
/** Mette la tela nel banco, più grande possibile. */
function stendi(banco, carta, w, h) { const k = Math.min((banco.clientWidth - 8) / w, (banco.clientHeight - 8) / h); carta.style.width = w * k + "px"; carta.style.height = h * k + "px"; }
/* ---- vista grande ---- */
let giroB = 0, indirizzi = [], zoom = 1;
const libera = () => { indirizzi.forEach((z) => URL.revokeObjectURL(z)); indirizzi = []; };
async function grande() {
  const io = ++giroB, l = S.pagine(), qui = S.pagina(); libera(); zoom = 1; $("#big").classList.remove("zoomato"); $("#big").scrollLeft = 0; $("#titbig").textContent = l.length === 1 ? "Anteprima" : `${l.length} pagine`;
  $("#grandi").innerHTML = l.map(() => `<img alt="" style="aspect-ratio:.707">`).join(""); const img = $$("#grandi img"), primo = Math.max(0, l.indexOf(qui));
  // prima la pagina toccata, poi le altre
  for (const i of [primo, ...l.keys()].filter((v, k, a) => a.indexOf(v) === k)) {
    try { const c = await S.componi(l[i], 1800); if (io !== giroB) return; const b = await inBlob(c, "image/jpeg", 0.85); img[i].style.aspectRatio = `${c.width}/${c.height}`; c.width = c.height = 0; const z = URL.createObjectURL(b); indirizzi.push(z); img[i].src = z; if (i === primo && i) { await img[i].decode().catch(() => {}); $("#big").scrollTop = img[i].offsetTop - 70; } } catch (e) { nota("Non riesco a mostrare una pagina: " + e.message); }
  }
}
/** Ingrandisce tenendo fermo sotto le dita il punto `a` (immagine e frazione), ora al centro `x`,`y` dello schermo. */
function ingrandisci(z, a, x, y) {
  zoom = Math.max(1, Math.min(4, z)); const big = $("#big"); big.classList.toggle("zoomato", zoom > 1.01); $$("#grandi img").forEach((i) => (i.style.width = zoom * 100 + "%"));
  if (!a) return; const q = a.p.getBoundingClientRect(); big.scrollTop += q.top + a.fy * q.height - y; big.scrollLeft += q.left + a.fx * q.width - x;
}
function ancora(x, y) {
  const l = $$("#grandi img"), p = l.find((i) => { const r = i.getBoundingClientRect(); return y <= r.bottom + 16; }) || l[l.length - 1]; if (!p) return null;
  const r = p.getBoundingClientRect(); return { p, fx: (x - r.left) / r.width, fy: (y - r.top) / r.height };
}
function legaGrande() {
  const big = $("#big"); let t0 = 0, x0, y0, due = null, dita = false;
  const misura = (t) => ({ d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  big.addEventListener("touchstart", (e) => { if (e.touches.length !== 2) return; const m = misura(e.touches); due = { d: m.d, z: zoom, a: ancora(m.x, m.y) }; dita = true; t0 = 0; }, { passive: true });
  big.addEventListener("touchmove", (e) => { if (!due || e.touches.length !== 2) return; e.preventDefault(); const m = misura(e.touches); ingrandisci((due.z * m.d) / due.d, due.a, m.x, m.y); }, { passive: false });
  const molla = (e) => { if (e.touches.length < 2) due = null; if (!e.touches.length) setTimeout(() => (dita = false), 50); };
  big.addEventListener("touchend", molla); big.addEventListener("touchcancel", molla);
  big.addEventListener("gesturestart", (e) => e.preventDefault()); // l'ingrandimento è il nostro, non quello di Safari
  // doppio tocco: avanti e indietro
  $("#grandi").addEventListener("pointerup", (e) => {
    if (!e.target.closest("img") || dita) return; const t = performance.now();
    if (t - t0 < 320 && Math.hypot(e.clientX - x0, e.clientY - y0) < 30) { t0 = 0; ingrandisci(zoom > 1.01 ? 1 : 2.4, ancora(e.clientX, e.clientY), e.clientX, e.clientY); if (zoom === 1) big.scrollLeft = 0; }
    else { t0 = t; x0 = e.clientX; y0 = e.clientY; }
  });
  ui.entra.big = grande; ui.esce.big = () => { giroB++; libera(); $("#grandi").innerHTML = ""; big.scrollLeft = 0; };
}
/* ---- gomma magica e oscura (stessa schermata) ---- */
let G = null, prossimoModo = "gomma"; // { p, modo, blob, passi, nuove, tratto, r, occupata }
export function apriOscura() { prossimoModo = "oscura"; ui.vai("gom"); }
/** I riquadri neri di «Oscura»: sono già nei pixel della pagina, qui si ridisegnano neri pieni anche dopo il filtro. */
export function disegnaNere(c, giro, nere) {
  if (!nere?.length) return; const x = c.getContext("2d"), W = giro % 180 ? c.height : c.width, H = giro % 180 ? c.width : c.height;
  x.save(); x.setTransform(1, 0, 0, 1, c.width / 2, c.height / 2); x.rotate((giro * Math.PI) / 180); x.translate(-W / 2, -H / 2); x.fillStyle = x.strokeStyle = "#000"; x.lineCap = x.lineJoin = "round";
  for (const o of nere) {
    if (o.q) x.fillRect(o.q[0] * W, o.q[1] * H, (o.q[2] - o.q[0]) * W, (o.q[3] - o.q[1]) * H);
    else { x.lineWidth = 2 * o.r * Math.max(W, H); x.beginPath(); o.l.forEach(([a, b], i) => x[i ? "lineTo" : "moveTo"](a * W, b * H)); if (o.l.length === 1) x.lineTo(o.l[0][0] * W + 0.1, o.l[0][1] * H); x.stroke(); }
  }
  x.restore();
}
/** Il nero scritto nei pixel: sotto non resta niente, nemmeno per la lettura del testo. */
async function brucia(blob, nere) {
  const b = await createImageBitmap(blob), c = tela(b.width, b.height); c.getContext("2d").drawImage(b, 0, 0); b.close(); disegnaNere(c, 0, nere);
  try { return await inBlob(c, "image/jpeg", 0.93); } finally { c.width = c.height = 0; }
}
async function disegnaGomma() {
  const g = G; if (!g) return; const c = await S.componi({ ...g.p, blob: g.blob, nere: [...(g.p.nere || []), ...g.nuove] }, 1800, true); if (g !== G) return;
  const t = $("#gtela"); t.width = c.width; t.height = c.height; t.getContext("2d").drawImage(c, 0, 0); await disegnaFirme(t, g.p); c.width = c.height = 0;
  stendi($("#gbanco"), t.parentElement, t.width, t.height); const s = $("#gsegno"); s.width = t.parentElement.clientWidth * 3; s.height = t.parentElement.clientHeight * 3;
}
// dal punto toccato sulla pagina girata al punto sull'immagine diritta
const dritto = ([x, y], g) => (g === 90 ? [y, 1 - x] : g === 180 ? [1 - x, 1 - y] : g === 270 ? [1 - y, x] : [x, y]);
const raggio = () => 0.002 + 0.068 * (+$("#gmis").value / 100) ** 2; // fine in basso, con più corsa dove serve precisione
function legaGomma() {
  const s = $("#gsegno"), punto = (e) => { const r = s.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const pulisci = () => s.getContext("2d").clearRect(0, 0, s.width, s.height);
  const riquadro = () => G.modo === "oscura" && G.tipo === "rett";
  const segna = () => {
    const x = s.getContext("2d"), l = Math.max(s.width, s.height); pulisci(); x.strokeStyle = x.fillStyle = G.modo === "oscura" ? "rgba(0,0,0,.6)" : "rgba(58,151,244,.45)"; x.lineCap = x.lineJoin = "round"; x.lineWidth = 2 * G.r * l;
    if (riquadro()) { const [a, b] = G.tratto[0], [c, d] = G.tratto[G.tratto.length - 1]; return x.fillRect(a * s.width, b * s.height, (c - a) * s.width, (d - b) * s.height); }
    x.beginPath(); G.tratto.forEach(([a, b], i) => x[i ? "lineTo" : "moveTo"](a * s.width, b * s.height)); if (G.tratto.length === 1) x.lineTo(G.tratto[0][0] * s.width + 0.1, G.tratto[0][1] * s.height); x.stroke();
  };
  const annulla = () => { if (G?.tratto && !G.occupata) { G.tratto = null; pulisci(); } };
  const zero = zoomabile($("#gbanco"), $("#gbanco .carta"), annulla);
  s.onpointerdown = (e) => { if (!G || G.occupata || G.tratto) return; try { s.setPointerCapture(e.pointerId); } catch {} G.tratto = [punto(e)]; segna(); };
  s.onpointermove = (e) => { if (G?.tratto && !G.occupata) { G.tratto.push(punto(e)); segna(); } };
  s.onpointercancel = annulla;
  s.onpointerup = async () => {
    const g = G; if (!g?.tratto || g.occupata) return; g.occupata = true;
    try {
      const punti = g.tratto.map((q) => dritto(q, g.p.giro));
      if (g.modo === "oscura") {
        if (riquadro()) { const [a, b] = punti[0], [c, d] = punti[punti.length - 1]; if (Math.abs(a - c) < 0.004 || Math.abs(b - d) < 0.004) return; g.nuove.push({ q: [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)] }); }
        else g.nuove.push({ l: punti, r: g.r });
      } else { const b = await createImageBitmap(g.blob), r = await chiedi("img", "gomma", [b, punti, g.r], [b]); if (g !== G) return; g.passi.push(g.blob); g.blob = r.blob; }
      await disegnaGomma();
    } catch (e) { nota((g.modo === "oscura" ? "Non riuscito: " : "Gomma non riuscita: ") + e.message); } finally { g.occupata = false; g.tratto = null; if (g === G) pulisci(); }
  };
  // mentre si sceglie la grandezza, un cerchio al centro la mostra
  $("#gmis").oninput = () => { if (!G) return; G.r = raggio(); pulisci(); const x = s.getContext("2d"); x.fillStyle = "rgba(58,151,244,.55)"; x.beginPath(); x.arc(s.width / 2, s.height / 2, G.r * Math.max(s.width, s.height), 0, 7); x.fill(); };
  $("#gmis").onchange = () => pulisci();
  const tipo = (t) => { $$("#gtipo button").forEach((z) => z.setAttribute("aria-pressed", z.dataset.k === t)); if (G) G.tipo = t; $("#grande").style.visibility = G?.modo === "oscura" && t === "rett" ? "hidden" : ""; };
  $("#gtipo").onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) tipo(b.dataset.k); };
  $("#gindietro").onclick = () => { if (!G || G.occupata) return; if (G.modo === "oscura") { if (!G.nuove.pop()) return; } else { if (!G.passi.length) return; G.blob = G.passi.pop(); } disegnaGomma(); };
  $("#gfatto").onclick = async () => {
    const g = G; if (!g || g.occupata) return; g.occupata = true;
    try {
      if (g.modo === "oscura") { if (g.nuove.length) await S.oscura(g.p, await brucia(g.p.blob, g.nuove), g.nuove); }
      else if (g.blob !== g.p.blob) await S.cambia(g.p, g.blob);
      ui.indietro();
    } catch (e) { nota("Non riuscito: " + e.message); } finally { g.occupata = false; }
  };
  ui.entra.gom = () => {
    const modo = prossimoModo; prossimoModo = "gomma"; const p = S.pagina(); if (!p?.blob) return ui.indietro(); G = { p, modo, blob: p.blob, passi: [], nuove: [], tratto: null, r: raggio(), tipo: "rett" }; zero(); pulisci();
    $("#gtit").textContent = modo === "oscura" ? "Oscura" : "Gomma magica"; $("#gdice").textContent = modo === "oscura" ? "Copri i dati riservati. Due dita per ingrandire." : "Passa il dito su quello che vuoi togliere. Due dita per ingrandire.";
    $("#gtipo").hidden = modo !== "oscura"; $("#gbanco").classList.toggle("con", modo === "oscura"); tipo("rett"); disegnaGomma().catch((e) => nota(e.message));
  };
  ui.esce.gom = () => { G = null; $("#gtela").width = $("#gtela").height = $("#gsegno").width = $("#gsegno").height = 0; };
}
/* ---- firme salvate ---- */
const leggi = async () => (await leggiVario("firme").catch(() => 0)) || [];
export const firmeSalvate = leggi;
const scrivi = (l) => salvaVario("firme", l.length ? l : undefined);
/** Ritaglia al tratto, con un filo di margine. */
function stretta(c) {
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return null; const m = 8, o = tela(x1 - x0 + 2 * m, y1 - y0 + 2 * m); o.getContext("2d").drawImage(c, x0 - m, y0 - m, o.width, o.height, 0, 0, o.width, o.height); return o;
}
/** Da una foto della firma su carta: la carta diventa trasparente, resta l'inchiostro. */
async function daFoto(file) {
  const b = await createImageBitmap(file), k = Math.min(1, 1200 / Math.max(b.width, b.height)), c = tela(b.width * k, b.height * k), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(b, 0, 0, c.width, c.height); b.close();
  // luce della carta stimata a riquadri: regge anche con un'ombra di traverso
  const W = c.width, H = c.height, im = x.getImageData(0, 0, W, H), d = im.data, L = 40, nx = Math.ceil(W / L), ny = Math.ceil(H / L), carta = new Float32Array(nx * ny);
  const luce = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = []; for (let y = j * L; y < Math.min(H, (j + 1) * L); y += 2) for (let z = i * L; z < Math.min(W, (i + 1) * L); z += 2) v.push(luce((y * W + z) * 4)); v.sort((a, b) => a - b); carta[j * nx + i] = v[Math.floor(v.length * 0.85)] || 255; }
  for (let y = 0; y < H; y++) for (let z = 0; z < W; z++) { const i = (y * W + z) * 4, a = (carta[Math.floor(y / L) * nx + Math.floor(z / L)] - luce(i) - 28) / 55; d[i + 3] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255; if (a > 0) { d[i] *= 0.75; d[i + 1] *= 0.75; d[i + 2] *= 0.75; } }
  x.putImageData(im, 0, 0); return stretta(c);
}
const nomina = (blob, proposto, poi) => chiedi1("Nome della firma", proposto, "Salva", async (nome) => { try { const l = await leggi(), f = { id: Date.now().toString(36) + l.length, nome, blob }; await scrivi([...l, f]); poi?.(f); } catch (e) { nota("Firma non salvata: " + e.message); } });
function disegnaNuova(scelta) {
  apri("Disegna la firma", `<canvas class="disegno" aria-label="Riquadro per la firma"></canvas><div class="segm misure" style="margin-top:12px"><button data-c="#111418" aria-pressed="true">Nero</button><button data-c="#14389a">Blu</button><button id="fpul">Cancella</button></div><button class="pieno grande" id="fok">Avanti</button>`, (f) => {
    const c = f.querySelector(".disegno"), x = c.getContext("2d"); let colore = "#111418", ult = null, tratti = [];
    requestAnimationFrame(() => { c.width = c.clientWidth * 3; c.height = c.clientHeight * 3; });
    const punto = (e) => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height]; };
    const linea = (a, b) => { x.strokeStyle = colore; x.lineWidth = 8; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); };
    const tutto = () => { x.clearRect(0, 0, c.width, c.height); for (const t of tratti) t.forEach((q, i) => linea(t[i - 1] || [q[0] + 0.1, q[1]], q)); };
    c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); ult = punto(e); tratti.push([ult]); linea(ult, [ult[0] + 0.1, ult[1]]); };
    c.onpointermove = (e) => { if (!ult) return; const q = punto(e); linea(ult, q); tratti[tratti.length - 1].push(q); ult = q; };
    c.onpointerup = c.onpointercancel = () => (ult = null);
    f.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { colore = b.dataset.c; f.querySelectorAll("[data-c]").forEach((z) => z.setAttribute("aria-pressed", z === b)); tutto(); }));
    $("#fpul").onclick = () => { tratti = []; tutto(); };
    $("#fok").onclick = async () => { const s = tratti.length && stretta(c); if (!s) return nota("Disegna la firma"); nomina(await inBlob(s), "La mia firma", scelta); };
  });
}
let scegliendo = null;
export async function apriFirme(scelta) {
  scegliendo = scelta; const l = await leggi(), url = l.map((f) => URL.createObjectURL(f.blob));
  apri("Le tue firme", `${l.length ? `<div class="firme">${l.map((f, i) => `<div><button class="lastra f" data-u="${i}"><img src="${url[i]}" alt=""><b>${esc(f.nome)}</b></button><button class="tondo lastra" data-r="${i}" aria-label="Rinomina">${u("matita")}</button><button class="tondo lastra" data-x="${i}" aria-label="Elimina">${u("cestino")}</button></div>`).join("")}</div>` : '<p class="nota2">Non ne hai ancora. Disegnala col dito o fotografala su un foglio bianco.</p>'}<div class="due pari"><button class="lastra" id="fdis">Disegna</button><button class="lastra" id="ffot">Da foto</button></div>`, (f) => {
    f.querySelectorAll("img").forEach((i) => (i.onload = () => URL.revokeObjectURL(i.src)));
    f.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => { chiudi(); scelta(l[+b.dataset.u]); }));
    f.querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { const v = l[+b.dataset.r]; chiedi1("Rinomina la firma", v.nome, "Salva", async (n) => { v.nome = n; await scrivi(l); apriFirme(scelta); }); }));
    f.querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => { const i = +b.dataset.x, prima = [...l]; l.splice(i, 1); await scrivi(l); apriFirme(scelta); nota("Firma eliminata", async () => { await scrivi(prima); apriFirme(scelta); }); }));
    $("#fdis").onclick = () => disegnaNuova(scelta); $("#ffot").onclick = () => $("#ffirma").click();
  });
}
/* ---- mettere la firma ---- */
// Il bersaglio è la pagina in scansione oppure le pagine di un PDF salvato.
let P = null, prossimo = null;
export function firmaSu(b) { prossimo = b; ui.vai("posa"); }
const rapporti = new WeakMap();
async function rapporto(blob) { if (!rapporti.has(blob)) { const b = await createImageBitmap(blob); rapporti.set(blob, b.height / b.width); b.close(); } return rapporti.get(blob); }
async function segnaFirme() {
  const c = $("#pcarta"); c.querySelectorAll(".fm").forEach((z) => { URL.revokeObjectURL(z.querySelector("img").src); z.remove(); }); if (!P) return; const W = c.clientWidth, H = c.clientHeight;
  for (const [i, f] of P.firme.entries()) {
    const w = f.w * W, h = w * (await rapporto(f.blob)), el = document.createElement("div"); el.className = "fm"; el.dataset.i = i; el.innerHTML = '<img alt=""><b aria-label="Togli">×</b><i aria-label="Ingrandisci">⤡</i>';
    el.querySelector("img").src = URL.createObjectURL(f.blob); Object.assign(el.style, { left: f.x * W - w / 2 + "px", top: f.y * H - h / 2 + "px", width: w + "px", height: h + "px" }); c.append(el);
  }
}
function metti(f) { if (!P) return; P.firme.push({ blob: f.blob, x: 0.68, y: 0.82, w: 0.34, g: P.giro }); segnaFirme(); }
/** La pagina in scansione: le firme già messe si portano nel verso in cui è girata adesso. */
function dellaScansione() {
  const p = S.pagina(); if (!p?.blob) return null;
  return {
    n: 1, giro: p.giro, tela: () => S.componi(p, 1800, true),
    async firme(c) {
      const l = (p.firme || []).map((f) => { const q = posto(f, p.giro); return { blob: f.blob, x: q.x, y: q.y, w: q.d % 180 ? (f.w * c.height) / c.width : f.w, g: p.giro, d: q.d }; });
      // una firma messa prima di girare la pagina resta girata con lei
      for (const f of l) if (f.d) { const b = await createImageBitmap(f.blob), o = f.d % 180 ? tela(b.height, b.width) : tela(b.width, b.height), x = o.getContext("2d"); x.translate(o.width / 2, o.height / 2); x.rotate((f.d * Math.PI) / 180); x.drawImage(b, -b.width / 2, -b.height / 2); if (f.d % 180) f.w *= b.height / b.width; f.blob = await inBlob(o); b.close(); }
      return l;
    },
    async salva([l]) { p.firme = l.map(({ blob, x, y, w, g }) => ({ blob, x, y, w, g })); if (!p.firme.length) delete p.firme; await S.salvaBozza(); ui.indietro(); },
  };
}
let zeroPosa = () => {};
async function pagina(i) {
  zeroPosa(); const io = P; io.i = i; io.pronta = false; $$("#pcarta .fm").forEach((z) => z.remove()); $$("#pfila button").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.i === i));
  const c = await io.b.tela(i); if (io !== P || io.i !== i) return; const t = $("#ptela"); t.width = c.width; t.height = c.height; t.getContext("2d").drawImage(c, 0, 0);
  io.firme = io.tutte[i] ||= io.b.firme ? await io.b.firme(c, i) : []; c.width = c.height = 0; stendi($("#pbanco"), $("#pcarta"), t.width, t.height); io.pronta = true; await segnaFirme();
}
async function apriPosa() {
  const b = prossimo || dellaScansione(); prossimo = null; if (!b) return ui.indietro();
  P = { b, i: 0, giro: b.giro || 0, tutte: [], firme: [] };
  // la stessa schermata serve la firma disegnata e il timbro della firma digitale
  $("#ptit").textContent = b.titolo || "Firma"; $("#pdice").textContent = b.nota || "Trascina la firma. Il pallino blu la ingrandisce, due dita ingrandiscono la pagina."; $("#pnuova").textContent = b.bottone || "Aggiungi firma"; $("#pfatto").textContent = b.fine || "Fatto"; $("#pfatto").disabled = false;
  $("#pfila").hidden = b.n < 2; $("#pbanco").classList.toggle("con", b.n > 1); $("#pfila").innerHTML = b.n > 1 ? Array.from({ length: b.n }, (_, i) => `<button data-i="${i}" aria-label="Pagina ${i + 1}">${i + 1}</button>`).join("") : "";
  $("#ptela").width = $("#ptela").height = 0; const io = P; await pagina(b.da || 0); if (io === P && !P.tutte.some((l) => l?.length)) apriFirme(metti);
}
function legaPosa() {
  const c = $("#pcarta"); let m = null;
  zeroPosa = zoomabile($("#pbanco"), c, () => { if (!m) return; Object.assign(m.f, { x: m.fx, y: m.fy, w: m.w }); m = null; segnaFirme(); });
  c.onpointerdown = (e) => {
    const el = e.target.closest(".fm"); if (!el || !P?.pronta) return; const f = P.firme[+el.dataset.i]; if (e.target.tagName === "B") { P.firme.splice(+el.dataset.i, 1); return segnaFirme(); }
    m = { f, el, id: e.pointerId, x: e.clientX, y: e.clientY, fx: f.x, fy: f.y, w: f.w, scala: e.target.tagName === "I", r: el.offsetHeight / el.offsetWidth }; try { c.setPointerCapture(e.pointerId); } catch {}
  };
  c.onpointermove = (e) => {
    if (!m || e.pointerId !== m.id) return; const W = c.clientWidth, H = c.clientHeight, R = c.getBoundingClientRect(), dx = (e.clientX - m.x) / R.width, dy = (e.clientY - m.y) / R.height, lim = (v) => Math.max(0, Math.min(1, v));
    if (m.scala) { const w = Math.max(0.08, Math.min(1, m.w + dx * 2)); m.f.w = w; } else { m.f.x = lim(m.fx + dx); m.f.y = lim(m.fy + dy); }
    const w = m.f.w * W, h = w * m.r; Object.assign(m.el.style, { left: m.f.x * W - w / 2 + "px", top: m.f.y * H - h / 2 + "px", width: w + "px", height: h + "px" });
  };
  c.onpointerup = c.onpointercancel = () => (m = null);
  $("#pnuova").onclick = () => { if (!P) return; if (!P.b.aggiungi) return apriFirme(metti); if (!P.pronta) return; P.b.aggiungi(P.tutte, P.i); segnaFirme(); };
  $("#pfila").onclick = (e) => { const b = e.target.closest("button"); if (b && P) pagina(+b.dataset.i).catch((z) => nota(z.message)); };
  $("#pfatto").onclick = async () => { if (!P?.pronta) return; try { await P.b.salva(Array.from({ length: P.b.n }, (_, i) => P.tutte[i] || [])); } catch (e) { nota("Non salvato: " + e.message); } };
  ui.entra.posa = () => apriPosa().catch((e) => nota("Non riesco ad aprire la pagina: " + e.message)); ui.esce.posa = () => { P = null; segnaFirme(); zeroPosa(); $("#ptela").width = $("#ptela").height = 0; };
  $("#ffirma").onchange = async (e) => {
    const l = [...e.target.files]; e.target.value = ""; if (!l.length || !scegliendo) return; const scelta = scegliendo; chiudi(); nota("Preparo la firma");
    const buone = []; for (const f of l) { try { const s = await daFoto(f); if (s) buone.push(await inBlob(s)); } catch {} }
    if (!buone.length) return nota("Non vedo la firma: usa un foglio bianco e più luce");
    const avanti = (i) => i < buone.length && nomina(buone[i], buone.length > 1 ? `Firma ${i + 1}` : "La mia firma", (f) => (i === buone.length - 1 ? (buone.length > 1 ? apriFirme(scelta) : scelta(f)) : avanti(i + 1)));
    avanti(0);
  };
}
export function legaExtra(scanner) { S = scanner; legaGrande(); legaGomma(); legaPosa(); }
