import test from "node:test"; import assert from "node:assert/strict"; import * as mupdf from "mupdf";
import { ordina, testoRighe, fondi, piatto, spazi, senzaScarti } from "../src/lib/lettura.js"; import { apri, esegui, testoDi, mettiTesto, trovaIn, haStrato, intoccabile } from "../src/lib/pdf-strumenti.js";
const z = (t, x, y, w, h = 0.015, c = 0.95) => ({ t, x, y, w, h, c }), pulito = (s) => s.replace(/\s+/g, " ").trim();
const vuota = (n = 1, ruota = 0) => { const d = new mupdf.PDFDocument(); for (let i = 0; i < n; i++) d.insertPage(-1, d.addPage([0, 0, 595, 842], ruota, {}, "0.9 g 60 700 200 30 re f")); return d.saveToBuffer("compress").asUint8Array().slice(); };
const RIGHE = [[z("Perché la società è così: € 128,47", 0.1, 0.1, 0.5)], [z("Bolletta", 0.1, 0.14, 0.12), z("n. 2026/0048 «prova» ≤ Ω", 0.5, 0.14, 0.4)]];
test("ordine di lettura: colonne sì, tabelle per riga, righe storte unite", () => {
  const col = []; for (let i = 0; i < 8; i++) col.push(z("s" + i, 0.08, 0.2 + i * 0.03, 0.38), z("d" + i, 0.54, 0.203 + i * 0.03, 0.38));
  assert.equal(testoRighe(ordina([z("Titolo", 0.1, 0.1, 0.8), ...col])).replace(/\s+/g, " "), "Titolo s0 s1 s2 s3 s4 s5 s6 s7 d0 d1 d2 d3 d4 d5 d6 d7");
  const tab = []; for (let i = 0; i < 8; i++) tab.push(z("a" + i, 0.08, 0.2 + i * 0.03, 0.1), z("b" + i, 0.8, 0.2 + i * 0.03, 0.08));
  assert.match(testoRighe(ordina(tab)), /^a0 b0\na1 b1\n/);
  assert.equal(ordina([z("uno", 0.1, 0.1, 0.2), z("due", 0.35, 0.106, 0.2), z("tre", 0.6, 0.112, 0.2)]).length, 1);
});
test("la fusione prende le parole sicure e tiene quello che solo l'altro ha visto", () => {
  const r = testoRighe(ordina(fondi([z("Perche no", 0.1, 0.1, 0.3, 0.02), z("In ombra", 0.1, 0.2, 0.3, 0.02)], [z("Perché", 0.11, 0.103, 0.15), z("no", 0.28, 0.103, 0.05), z("x#", 0.11, 0.203, 0.05, 0.015, 0.2)], 1.41)));
  assert.match(r, /^Perché no\s+In ombra$/);
});
test("testo invisibile: si estrae, si cerca, sta al posto giusto anche su pagine ruotate", () => {
  for (const ruota of [0, 90, 180, 270]) {
    const f = mettiTesto(mupdf, apri(mupdf, vuota(2, ruota)), { 1: RIGHE }), d = apri(mupdf, f.by), t = testoDi(d); assert.equal(f.pagine, 2); assert.equal(t[0], "");
    assert.equal(pulito(t[1]), "Perché la società è così: € 128,47 Bolletta n. 2026/0048 «prova» ≤ Ω", "ruota " + ruota); assert.ok(haStrato(d, 1) && !haStrato(d, 0));
    const [[b]] = trovaIn(d.loadPage(1), "BOLLETTA"); assert.ok(Math.abs(b.x - 0.1) < 0.01 && Math.abs(b.w - 0.12) < 0.012 && Math.abs(b.y + b.h / 2 - 0.1475) < 0.01, JSON.stringify([ruota, b]));
    assert.equal(trovaIn(d.loadPage(1), "societa e cosi").length, 1); assert.equal(trovaIn(d.loadPage(1), "zzz").length, 0);
  }
});
test("il testo non cambia l'aspetto della pagina", () => {
  const by = vuota(), a = mettiTesto(mupdf, apri(mupdf, by), { 0: RIGHE }).by, px = (x) => Buffer.from(apri(mupdf, x).loadPage(0).toPixmap([1, 0, 0, 1, 0, 0], mupdf.ColorSpace.DeviceRGB, false).getPixels()); assert.ok(px(by).equals(px(a)));
});
test("rileggere sostituisce il testo; gli altri strumenti lo conservano", () => {
  const a = mettiTesto(mupdf, apri(mupdf, vuota()), { 0: RIGHE }).by, n = esegui(mupdf, "Numeri pagina", [apri(mupdf, a)], { dove: "In basso", formato: "Pagina 1" }).file[0].by;
  const b = mettiTesto(mupdf, apri(mupdf, n), { 0: [[z("Seconda lettura", 0.1, 0.1, 0.4)]] }).by; assert.equal(pulito(testoDi(apri(mupdf, b))[0]).split(" ").sort().join(" "), "1 Pagina Seconda lettura");
  const u = esegui(mupdf, "Unisci", [apri(mupdf, vuota()), apri(mupdf, a)]).file[0].by; assert.match(testoDi(apri(mupdf, u))[1], /società/); assert.ok(haStrato(apri(mupdf, u), 1));
  assert.ok(a.length < vuota().length + 6000, "il testo pesa troppo");
});
test("un PDF cifrato o firmato non si riscrive", () => { const d = apri(mupdf, vuota()); assert.equal(intoccabile(d), false); d.getTrailer().get("Root").put("AcroForm", { SigFlags: 3 }); assert.equal(intoccabile(d), true); const p = esegui(mupdf, "Password", [apri(mupdf, vuota())], { pw: "x" }).file[0].by; assert.equal(intoccabile(apri(mupdf, p, "x")), true); });
test("ricerca senza accenti, con la posizione d'origine", () => { const { s, da } = piatto("È  l’Università"); assert.equal(s, "e l'universita"); assert.equal(da[2], 3); });
test("spazi mancanti dopo la punteggiatura, senza toccare ore, numeri e indirizzi", () => { for (const [a, b] of [["Scadenza pagamento:05/12/2026", "Scadenza pagamento: 05/12/2026"], ["Bolletta n.2026/1", "Bolletta n. 2026/1"], ["ore 8:30, € 1.235,80", "ore 8:30, € 1.235,80"], ["https://casa:80/a,b", "https://casa:80/a,b"], ["S.p.A. S.r.l.", "S.p.A. S.r.l."]]) assert.equal(spazi(a), b); });
test("trame e disegni non diventano testo; numeri e codici veri restano", () => {
  const p = (t, c) => ({ t, c }), tappeto = ["i", "©", "?", "A", "e", ".", "4", "8", "2", "X"].map((t) => p(t, 0.6));
  assert.deepEqual(senzaScarti([...tappeto, p("OOD", 0.59)]), []); assert.deepEqual(senzaScarti([p("mnmL urerendmm n ro", 0.54)]), []);
  assert.deepEqual(senzaScarti([p("Totale", 0.94), p("3", 0.95), p("12", 0.9), p("x", 0.55), p("47,50", 0.63)]).map((x) => x.t), ["Totale", "3", "12", "47,50"]);
});
