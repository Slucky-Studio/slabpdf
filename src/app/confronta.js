// Schermata del confronto: elenco delle modifiche e pagine da sfogliare, "Prima" e "Dopo" nello stesso posto.
import { $, $$, ui, esc, nota } from "./ui.js";
import { chiedi } from "./motori.js";
let giro = 0, oss;
const taglia = (t) => (t.length > 160 ? t.slice(0, 157) + "…" : t);
const plurale = (n, uno, tanti) => (n === 1 ? "1 " + uno : `${n} ${tanti}`);
const tocca = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export function legaConfronta() { ui.esce.conf = () => { giro++; oss?.disconnect(); $("#cfc").innerHTML = ""; chiedi("pdf", "confChiudi").catch(() => {}); }; }

/** `docs`: [prima, dopo] come { n, blob, pw }. `letta`: il testo viene in parte da una lettura automatica. */
export async function mostraConfronto(docs, letta, testo) {
  ui.vai("conf"); const io = ++giro, c = $("#cfc"); c.innerHTML = '<div class="lastra campo"><b style="margin:0"><span class="attesa"></span>Confronto il testo</b></div>';
  let r; try { r = await chiedi("pdf", "confApri", docs.map(({ blob, pw }) => ({ blob, pw }))); } catch (e) { if (io === giro) c.innerHTML = `<div class="lastra campo"><b style="margin:0">Non riuscito. ${esc(e.message)}.</b></div>`; return; }
  if (io !== giro) return;
  const nomi = ["Prima", "Dopo"], zone = [], di = (k, l) => r.cambi.flatMap((x) => (l ? x.dopo : x.prima)?.riquadri.filter((q) => q.pag === r.coppie[k][l]) || []);
  const titolo = ([i, j]) => (i === null ? `Pagina ${j + 1}, solo nel dopo` : j === null ? `Pagina ${i + 1}, solo nel prima` : i === j ? `Pagina ${i + 1}` : `Pagina ${i + 1} → ${j + 1}`);
  const coppiaDi = (x) => r.coppie.findIndex(([i, j]) => (x.prima ? i === x.prima.pag : j === x.dopo.pag));
  const avvisi = [
    ...(letta ? ["Parte del testo viene dalla lettura automatica: alcune differenze possono essere errori di lettura"] : []),
    ...(r.senzaTesto.a.length || r.senzaTesto.b.length ? ["Dove non c'è testo confronto solo le immagini: controlla a occhio"] : []),
  ];
  c.innerHTML = `<div class="lastra campo"><b id="cfs"></b><p class="nota2" style="margin:0">Prima: ${esc(docs[0].n)}<br>Dopo: ${esc(docs[1].n)}</p>${avvisi.length ? `<p class="nota2" style="margin:10px 0 0">${avvisi.join(". ")}.</p>` : ""}</div>
  ${r.cambi.length ? `<div class="lastra lista" id="cfl">${r.cambi.slice(0, 200).map((x, n) => `<button class="voce cambio" data-n="${n}"><div><small>Pagina ${(x.dopo || x.prima).pag + 1}</small>${x.prima ? `<del>${esc(taglia(x.prima.testo))}</del>` : ""}${x.dopo ? `<ins>${esc(taglia(x.dopo.testo))}</ins>` : ""}</div></button>`).join("")}</div>${r.cambi.length > 200 ? `<p class="nota2">Qui le prime 200 su ${r.cambi.length}: le altre sono nel testo da copiare.</p>` : ""}<button class="lastra grande" id="cfe" style="margin-bottom:14px">Elenco da copiare</button><div id="cft"></div>` : ""}
  <div id="cfp">${r.coppie.map(([i, j], k) => `<div class="cfr" data-k="${k}"><header><div><h2>${titolo([i, j])}</h2><small>Controllo</small></div>${i !== null && j !== null ? '<div class="segm"><button data-l="0" aria-pressed="false">Prima</button><button data-l="1" aria-pressed="true">Dopo</button></div>' : ""}</header><div class="cff ${j === null ? "l0" : "l1"}">${[0, 1].map((l) => (r.coppie[k][l] === null ? "" : `<div class="cfl c${l}" style="aspect-ratio:${r.misure[l][r.coppie[k][l]].join("/")}"><canvas width="0" height="0"></canvas></div>`)).join("")}</div></div>`).join("")}</div>`;
  const carta = (k) => $(`#cfp [data-k="${k}"]`);
  const lato = (k, l) => { const e = carta(k); e.querySelector(".cff").className = "cff l" + l; e.querySelectorAll("[data-l]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.l === l)); };
  function segni(k) {
    const e = carta(k);
    for (const l of [0, 1]) {
      const f = e.querySelector(".c" + l); if (!f) continue; f.querySelectorAll("i").forEach((z) => z.remove());
      const t = di(k, l), z = (zone[k]?.[l ? "zoneB" : "zone"] || []).filter((q) => !t.some((x) => tocca(q, x)));
      for (const [q, tipo] of [...t.map((q) => [q, l ? "piu" : "meno"]), ...z.map((q) => [q, "forma"])]) { const i = document.createElement("i"); i.className = tipo; i.style.cssText = `left:${q.x * 100}%;top:${q.y * 100}%;width:${q.w * 100}%;height:${q.h * 100}%`; f.append(i); }
    }
  }
  let grafiche = 0, diverse = 0, fatte = 0;
  const somma = () => {
    const n = r.cambi.length, fine = fatte === r.coppie.length;
    $("#cfs").textContent = !n && fine && !diverse ? "Nessuna differenza trovata" : [n ? plurale(n, "modifica al testo", "modifiche al testo") : "", grafiche ? plurale(grafiche, "differenza grafica", "differenze grafiche") : "", fine ? (diverse ? plurale(diverse, "pagina diversa", "pagine diverse") : "") : `controllo le pagine: ${fatte} di ${r.coppie.length}`].filter(Boolean).join(", ") || "Il testo è uguale";
  };
  somma(); r.coppie.forEach((_, k) => segni(k));
  c.onclick = (e) => {
    const x = e.target.closest("[data-n]"); if (x) { const m = r.cambi[+x.dataset.n], k = coppiaDi(m); if (k < 0) return; if (r.coppie[k][0] !== null && r.coppie[k][1] !== null) lato(k, m.dopo ? 1 : 0); carta(k).scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    const p = e.target.closest(".cfr"); if (!p) return; const k = +p.dataset.k, due = r.coppie[k][0] !== null && r.coppie[k][1] !== null; if (!due) return;
    const b = e.target.closest("[data-l]"); if (b) return lato(k, +b.dataset.l); if (e.target.closest(".cff")) lato(k, p.querySelector(".cff").classList.contains("l1") ? 0 : 1);
  };
  if ($("#cfe")) $("#cfe").onclick = () => testo($("#cft"), { n: `Confronto ${docs[0].n}` }, r.cambi.map((x) => `Pagina ${(x.dopo || x.prima).pag + 1}\n${x.prima ? "Tolto: " + x.prima.testo + "\n" : ""}${x.dopo ? "Aggiunto: " + x.dopo.testo : ""}`.trim()).join("\n\n"));
  // le immagini si disegnano solo quando si vedono, e si liberano quando escono: la memoria del telefono è poca
  const chiesto = new Set();
  oss = new IntersectionObserver((v) => v.forEach(async (z) => {
    const k = +z.target.dataset.k;
    if (!z.isIntersecting) { chiesto.delete(k); z.target.querySelectorAll("canvas").forEach((t) => (t.width = t.height = 0)); return; }
    if (chiesto.has(k)) return; chiesto.add(k);
    try { for (const l of [0, 1]) { const i = r.coppie[k][l]; if (i === null) continue; const { b } = await chiedi("pdf", "confPagina", [l, i, 1100]); if (io !== giro || !chiesto.has(k)) return b.close(); const t = z.target.querySelector(`.c${l} canvas`); t.width = b.width; t.height = b.height; t.getContext("2d").drawImage(b, 0, 0); b.close(); } } catch (e) { if (io === giro) nota("Non riesco a mostrare una pagina: " + e.message); }
  }), { root: $("#conf"), rootMargin: "300px" });
  $$("#cfp .cfr").forEach((e) => oss.observe(e));
  for (let k = 0; k < r.coppie.length; k++) {
    const [i, j] = r.coppie[k]; let diversa = i === null || j === null;
    if (!diversa) { try { zone[k] = await chiedi("pdf", "confCoppia", [k]); } catch { zone[k] = null; } if (io !== giro) return; const t = di(k, 0).concat(di(k, 1)), solo = (zone[k]?.zone || []).filter((q) => !di(k, 0).some((x) => tocca(q, x))); grafiche += solo.length; diversa = !!(t.length || solo.length); }
    if (diversa) diverse++; fatte++; segni(k); somma();
    const s = carta(k).querySelector("small"); s.textContent = i === null || j === null ? "Pagina in più" : diversa ? "Diversa" : zone[k] ? "Uguale" : "Non controllata"; s.classList.toggle("diversa", diversa);
  }
}
