// Firma digitale: certificato (creato qui o da file), timbro da mettere sulla pagina, copia firmata.
import { $, ui, esc, nota, apri, chiudi, condividi, chiediPw, nomeFile } from "./ui.js";
import * as AR from "./archivio.js"; import { chiedi } from "./motori.js"; import { firmaSu, firmeSalvate } from "./extra.js"; import * as OCR from "./ocr.js";
let A; export const collegaFirma = (app) => (A = app);
const certificato = () => AR.leggiVario("cert").catch(() => 0);
const data = (t) => new Date(t).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
const campo = (t, id, tipo = "text", extra = "") => `<label class="campo" style="display:block;padding:0;margin-bottom:12px"><b>${t}</b><input class="scrivi" id="${id}" type="${tipo}" autocomplete="off" maxlength="80" ${extra}></label>`;
const lavora = (b, t) => { b.disabled = true; b.innerHTML = `<span class="attesa"></span>${t}`; };

/** Punto di partenza: serve un certificato, poi la password, poi si mette il timbro. */
export async function firmaDigitale(d, poi) {
  if (!d) return nota("Scegli un documento");
  if (!d.p) return nota("Il documento è protetto: togli prima la password con Sblocca");
  const c = await certificato(); c ? conCertificato(c, d, poi) : senza(d, poi);
}
function senza(d, poi) {
  apri("Certificato", `<p class="nota2">Per la firma digitale serve un certificato. Resta solo su questo telefono, chiuso da una password.</p><button class="pieno grande" id="cnuovo">Crea il mio certificato</button><button class="lastra grande" id="cfile" style="margin-top:12px">Ho un file .p12 o .pfx</button><p class="nota2" style="margin-top:16px">Con il certificato creato qui, chi riceve il PDF vede se è stato modificato, ma la tua identità non è garantita da nessuno: <b>non vale come una firma a mano</b>. Per quello serve una firma qualificata.</p>`, () => {
    $("#cnuovo").onclick = () => nuovo(d, poi);
    $("#cfile").onclick = () => daFile(d, poi);
  });
}
function nuovo(d, poi) {
  apri("Nuovo certificato", `${campo("Nome e cognome", "cnome")}${campo("Password (almeno 6 caratteri)", "cpw", "password")}${campo("Ripeti la password", "cpw2", "password")}<p class="nota2">Se dimentichi la password non si può recuperare: dovrai creare un altro certificato.</p><button class="pieno grande" id="cfai">Crea</button>`, () => {
    $("#cfai").onclick = async () => {
      const nome = $("#cnome").value.trim(), pw = $("#cpw").value, b = $("#cfai");
      if (!nome) return nota("Scrivi nome e cognome"); if (pw.length < 6) return nota("La password deve avere almeno 6 caratteri"); if (pw !== $("#cpw2").value) return nota("Le due password sono diverse");
      lavora(b, "Creo il certificato");
      try { const p12 = await chiedi("pdf", "certificatoCrea", [{ nome, password: pw }]); await tieni(p12, pw, d, poi); }
      catch (e) { b.disabled = false; b.textContent = "Crea"; nota("Non riuscito: " + e.message); }
    };
  });
}
/** Controlla che il .p12 si apra e lo salva insieme a quello che serve per mostrarlo. */
async function tieni(p12, pw, d, poi) {
  const i = await chiedi("pdf", "certificatoInfo", [p12, pw]), c = { p12, ...i };
  await AR.salvaVario("cert", c); conCertificato(c, d, poi);
}
let attesa;
function daFile(d, poi) { attesa = { d, poi }; $("#fp12").click(); }
export function legaFirma() {
  $("#fp12").onchange = async (e) => {
    const [f] = e.target.files; e.target.value = ""; if (!f || !attesa) return; const { d, poi } = attesa;
    const p12 = new Uint8Array(await f.arrayBuffer()), pw = await chiediPw(f.name); if (pw === null) return;
    try { await tieni(p12, pw, d, poi); } catch (x) { nota(x.message); }
  };
}
async function conCertificato(c, d, poi) {
  const firme = await firmeSalvate(), scaduto = c.scade < Date.now();
  apri("Firma digitale", `<div class="campo" style="padding:0"><b style="margin-bottom:2px">${esc(c.nome)}</b><p class="nota2" style="margin:0 0 14px">${c.autofirmato ? "Certificato personale, non riconosciuto da enti" : "Emesso da " + esc(c.emittente)}. ${scaduto ? "Scaduto il " : "Vale fino al "}${data(c.scade)}.</p></div>
  ${scaduto ? "" : `${campo("Password del certificato", "cpw", "password")}${firme.length ? `<div class="campo" style="padding:0;margin-bottom:14px"><b>Disegno nel timbro</b><div class="segm" id="cdis"><button aria-pressed="true" data-i="-1">Nessuno</button>${firme.map((f, i) => `<button aria-pressed="false" data-i="${i}">${esc(f.nome)}</button>`).join("")}</div></div>` : ""}<button class="pieno grande" id="cvai">Avanti</button>`}
  <div class="due pari" style="margin-top:14px"><button class="lastra" id="cp12">Salva una copia</button><button class="lastra" id="ccer">Parte pubblica</button></div><button class="lastra grande" id="cvia" style="margin-top:12px">${scaduto ? "Cambia certificato" : "Elimina il certificato"}</button>`, (f) => {
    f.querySelector("#cdis")?.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) f.querySelectorAll("#cdis button").forEach((x) => x.setAttribute("aria-pressed", x === b)); });
    $("#cp12").onclick = () => condividi([new File([c.p12], `Certificato ${nomeFile(c.nome)}.p12`, { type: "application/x-pkcs12" })]);
    $("#ccer").onclick = () => condividi([new File([c.der], `Certificato ${nomeFile(c.nome)}.cer`, { type: "application/pkix-cert" })]);
    $("#cvia").onclick = () => apri("Eliminare il certificato?", `<p class="nota2">Le firme già fatte restano valide. Senza una copia non potrai più firmare con questo certificato.</p><button class="pieno grande" id="csi">Elimina</button><button class="lastra grande" id="cno" style="margin-top:12px">Annulla</button>`, () => { $("#cno").onclick = () => conCertificato(c, d, poi); $("#csi").onclick = async () => { await AR.salvaVario("cert"); senza(d, poi); }; });
    if ($("#cvai")) $("#cvai").onclick = async () => {
      const pw = $("#cpw").value, b = $("#cvai"), i = +(f.querySelector("#cdis [aria-pressed=true]")?.dataset.i ?? -1); if (!pw) return nota("Scrivi la password"); lavora(b, "Controllo");
      try { await chiedi("pdf", "certificatoInfo", [c.p12, pw]); chiudi(); await posa(c, pw, d, firme[i]?.blob, poi); }
      catch (e) { b.disabled = false; b.textContent = "Avanti"; nota(e.message); }
    };
  });
}
/** Il timbro che si vede sulla pagina: eventuale firma disegnata, nome e data. */
async function timbro(nome, disegno) {
  const c = document.createElement("canvas"), x = c.getContext("2d"), largo = 760, alto = 220, dis = disegno ? await createImageBitmap(disegno) : null, sx = dis ? 280 : 0;
  c.width = largo + sx; c.height = alto;
  if (dis) { const k = Math.min(260 / dis.width, 190 / dis.height); x.drawImage(dis, (260 - dis.width * k) / 2, (alto - dis.height * k) / 2, dis.width * k, dis.height * k); dis.close(); }
  x.fillStyle = "#1d74d2"; x.fillRect(sx + 4, 24, 8, alto - 48);
  const riga = (t, y, corpo, peso, colore) => { let s = corpo; do x.font = `${peso} ${s}px -apple-system, system-ui, sans-serif`; while (x.measureText(t).width > largo - 56 && (s -= 2) > 14); x.fillStyle = colore; x.fillText(t, sx + 36, y); };
  const ora = new Date();
  riga("Firmato digitalmente da", 62, 36, 400, "#3c4356"); riga(nome, 124, 54, 700, "#0d0f14"); riga(`${ora.toLocaleDateString("it-IT")} alle ${ora.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`, 180, 36, 400, "#3c4356");
  const b = await new Promise((ok, no) => c.toBlob((z) => (z ? ok(z) : no(new Error("memoria finita"))), "image/png")); c.width = c.height = 0; return b;
}
async function posa(c, password, d, disegno, poi) {
  const blob = await AR.leggiFile(d.id), mis = await chiedi("pdf", "leggi", [blob]), png = await timbro(c.nome, disegno), primo = () => ({ blob: png, x: 0.7, y: 0.87, w: disegno ? 0.48 : 0.38, g: 0 });
  let messo = false;
  firmaSu({
    titolo: "Firma digitale", nota: "Trascina il timbro dove serve. Per ingrandirlo tira il pallino blu.", bottone: "Metti qui", fine: "Firma", n: mis.length, da: mis.length - 1,
    async tela(i) { const { b } = await chiedi("pdf", "pagina", [i, 1600]), t = document.createElement("canvas"); t.width = b.width; t.height = b.height; t.getContext("2d").drawImage(b, 0, 0); b.close(); return t; },
    async firme(_, i) { if (messo || i !== mis.length - 1) return []; messo = true; return [primo()]; },
    aggiungi: (tutte, i) => { tutte.forEach((l) => l?.splice(0)); tutte[i].push(primo()); },
    async salva(tutte) {
      const pag = tutte.findIndex((l) => l.length); if (pag < 0) return nota("Tocca Metti qui per rimettere il timbro");
      const { x, y, w } = tutte[pag][0], b = $("#pfatto"); if (b.disabled) return; b.disabled = true; b.textContent = "Firmo";
      try {
        // il testo di una scansione va letto prima: dopo la firma il PDF non si può più riscrivere
        if (OCR.attiva() && (OCR.inCorso(d) || !OCR.testoDoc(d))) { b.textContent = "Leggo il testo"; await OCR.leggi(d, "leggero").catch(() => {}); }
        b.textContent = "Firmo";
        const png2 = new Uint8Array(await png.arrayBuffer()), r = await chiedi("pdf", "firmaDigitale", [await AR.leggiFile(d.id), { p12: c.p12, password, pag, x, y, w, png: png2 }]);
        const n = await A.aggiungiPdf(`${d.n} (firmato digitalmente)`, r, { c: d.c }); ui.indietro(); poi ? poi(n) : nota("Salvato: " + n.n);
      } finally { b.disabled = false; b.textContent = "Firma"; }
    },
  });
}
