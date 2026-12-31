import test from "node:test"; import assert from "node:assert/strict"; import * as mupdf from "mupdf";
import { apri, esegui, testoDi, mettiTesto } from "../src/lib/pdf-strumenti.js";
import { leggiSegni, mettiSegni, applicaSegni, parole, seleziona, cercaSegreti, oscura, DATI } from "../src/lib/pdf-segni.js";
const salva = (d) => d.saveToBuffer("compress").asUint8Array().slice();
const crea = (pagine, ruota = 0) => { const d = new mupdf.PDFDocument(), f = d.addSimpleFont(new mupdf.Font("Helvetica")), r = d.addObject({ Font: { F1: f } }); for (const righe of pagine) d.insertPage(-1, d.addPage([0, 0, 595, 842], ruota, r, righe.map((t, i) => `BT /F1 14 Tf 60 ${780 - i * 30} Td (${t}) Tj ET`).join(" "))); return salva(d); };
const apriB = (by) => apri(mupdf, by.slice());
/** Tutto quello che il file contiene, decompresso: oggetti e flussi. */
const dentro = (by) => { const d = apriB(by); let s = ""; for (let i = 1; i < d.countObjects(); i++) { const o = d.newIndirect(i); s += o.resolve().toString(); if (o.isStream()) try { s += new TextDecoder("latin1").decode(o.readStream().asUint8Array()); } catch {} } return s; };
const TUTTI = [{ t: "evid", c: [1, 0.85, 0], q: [[60, 50, 200, 66]] }, { t: "sott", c: [1, 0, 0], q: [[60, 80, 200, 96]] }, { t: "barra", c: [0, 0.5, 0], q: [[60, 110, 200, 126]] }, { t: "disegno", c: [0, 0, 1], s: 4, l: [[[30, 200], [80, 240], [150, 210]]] }, { t: "testo", c: [0, 0, 0], corpo: 16, r: [60, 300, 300, 340], txt: "Città è € 5" }, { t: "nota", c: [1, 0.8, 0], r: [400, 100, 420, 120], txt: "da ricontrollare" }];

test("annotazioni: si salvano, si rileggono uguali, si spostano e si cancellano, anche su pagine ruotate", () => {
  for (const ruota of [0, 90, 180, 270]) {
    const a = applicaSegni(apriB(crea([["Alfa"]], ruota)), { 0: { metti: TUTTI } });
    const l = leggiSegni(apriB(a.by).loadPage(0)); assert.deepEqual(l.map((o) => o.t), TUTTI.map((o) => o.t), "rotazione " + ruota);
    assert.deepEqual(l[0].q, TUTTI[0].q); assert.deepEqual(l[3].l, TUTTI[3].l); assert.equal(l[3].s, 4); assert.deepEqual(l[4].r, TUTTI[4].r); assert.equal(l[4].corpo, 16); assert.equal(l[4].txt, "Città è € 5"); assert.equal(l[5].txt, "da ricontrollare");
    const b = applicaSegni(apriB(a.by), { 0: { togli: [l[0].k, l[5].k], metti: [{ ...l[5], r: [300, 200, 320, 220] }] } });
    const m = leggiSegni(apriB(b.by).loadPage(0)); assert.deepEqual(m.map((o) => o.t).sort(), ["barra", "disegno", "nota", "sott", "testo"]); assert.deepEqual(m.find((o) => o.t === "nota").r, [300, 200, 320, 220]);
    assert.match(testoDi(apriB(b.by))[0], /Alfa/);
  }
});
test("unisci, dividi ed estrai portano con sé le annotazioni", () => {
  const by = applicaSegni(apriB(crea([["Uno"], ["Due"]])), { 1: { metti: TUTTI } }).by;
  for (const [nome, docs, opz, file, pag] of [["Unisci", [by, crea([["Tre"]])], {}, 0, 1], ["Dividi", [by], { modo: "Ogni pagina" }, 1, 0], ["Estrai pagine", [by], { pagine: [1] }, 0, 0]]) {
    const r = esegui(mupdf, nome, docs.map(apriB), opz).file[file];
    assert.equal(leggiSegni(apriB(r.by).loadPage(pag)).length, TUTTI.length, nome);
  }
});
test("evidenziare: si aggancia alle parole come una selezione", () => {
  const l = parole(apriB(crea([["Prima riga di prova", "Seconda riga qui"]])).loadPage(0));
  assert.deepEqual(l.map((w) => w[5]), ["Prima", "riga", "di", "prova", "Seconda", "riga", "qui"]);
  const mezzo = (w) => [(w[0] + w[2]) / 2, (w[1] + w[3]) / 2];
  assert.equal(seleziona(l, mezzo(l[0]), mezzo(l[1])).length, 1); const due = seleziona(l, mezzo(l[2]), mezzo(l[4])); assert.equal(due.length, 2); assert.ok(Math.abs(due[0][0] - l[2][0]) < 0.2 && Math.abs(due[1][2] - l[4][2]) < 0.2);
  assert.deepEqual(seleziona(l, [400, 600], [500, 620]), []);
  const oltre = seleziona(l, mezzo(l[0]), [500, mezzo(l[4])[1]]); assert.equal(oltre.length, 2); assert.ok(Math.abs(oltre[1][2] - l[6][2]) < 0.2, "oltre la fine prende tutta la riga");
});
test("dati sensibili: nomi, indirizzi e altri dati, senza prendere il resto", () => {
  const uno = (righe, tipi) => cercaSegreti(apriB(crea([righe])).loadPage(0), { dati: tipi }).map((x) => x.txt), nomi = (...r) => uno(r, ["Nome e cognome"]), vie = (...r) => uno(r, ["Indirizzo"]), altro = (t, r) => uno([r], [t]);
  assert.deepEqual(nomi("Spedire a Mario Rossi entro lunedi"), ["Mario Rossi"]); assert.deepEqual(nomi("il Sig. Kowalczyk Zbigniew paga", "e Kowalczyk firma"), ["Kowalczyk Zbigniew", "Kowalczyk"]); assert.deepEqual(nomi("COGNOME / SURNAME", "QUARANTINI"), ["QUARANTINI"]);
  assert.deepEqual(nomi("Pratica di Xavi Zorzut", "CF ZRZXVA80A01H501U"), ["Xavi Zorzut"], "nome raro, dal codice fiscale");
  assert.deepEqual(vie("Abita in Via Monte Cavallo 14/B", "33081 AVIANO PN dal 2020"), ["Via Monte Cavallo 14/B 33081 AVIANO PN"]); assert.deepEqual(vie("Piazza XX Settembre, 5 - 33170 Pordenone"), ["Piazza XX Settembre, 5 - 33170 Pordenone"]); assert.deepEqual(vie("in Strada Pedemontana Centrale 22"), ["Strada Pedemontana Centrale 22"]);
  assert.deepEqual(altro("Data e luogo di nascita", "nato a Udine il 14 maggio 1961"), ["14 maggio 1961", "Udine"]); assert.deepEqual(altro("Carta di pagamento", "Numero 4111 1111 1111 1112 ok"), []); assert.deepEqual(altro("Carta di pagamento", "Carta 4111 1111 1111 1111 ok"), ["4111 1111 1111 1111"]);
  assert.deepEqual(altro("Partita IVA", "P.IVA 00743110157 fine"), ["00743110157"]); assert.deepEqual(altro("Targa", "Auto AB123CD grigia"), ["AB123CD"]); assert.deepEqual(altro("Documento d'identità", "Documento CA12345AB valido"), ["CA12345AB"]); assert.deepEqual(altro("Codici cliente e utenza", "Codice cliente 812 345 678"), ["812 345 678"]); assert.deepEqual(altro("Password e PIN", "PIN 4821 attivo"), ["4821"]);
  for (const no of ["La Regione Friuli Venezia Giulia e il Comune di San Giorgio", "Reggio Emilia, Ospedale Santa Maria degli Angeli", "Inviare via PEC o via Internet entro 30 giorni", "Corso di Aggiornamento 2026, Articolo 12 Legge 104", "Il Consiglio di Stato e la Corte dei Conti"]) assert.deepEqual(uno([no], ["Nome e cognome", "Indirizzo", "Data e luogo di nascita", "Targa", "Codici cliente e utenza"]), [], no);
});
test("dati tipici: trova quelli veri e lascia stare date, importi e numeri corti", () => {
  const trova = (t, tipo) => cercaSegreti(apriB(crea([[t]])).loadPage(0), { dati: [tipo] }).map((x) => x.txt);
  assert.deepEqual(trova("CF: RSSMRA80A01H501U fine", "Codice fiscale"), ["RSSMRA80A01H501U"]);
  assert.deepEqual(trova("Bonifico IT60 X054 2811 1010 0000 0123 456 grazie", "IBAN"), ["IT60 X054 2811 1010 0000 0123 456"]);
  assert.deepEqual(trova("IT60X0542811101000000123456 Banca", "IBAN"), ["IT60X0542811101000000123456"]);
  assert.deepEqual(trova("Conto DE89 3704 0044 0532 0130 00 BIC", "IBAN"), ["DE89 3704 0044 0532 0130 00"]);
  assert.deepEqual(trova("Scrivi a mario.rossi@esempio.it, grazie", "Email"), ["mario.rossi@esempio.it"]);
  assert.deepEqual(trova("Tel. +39 333 1234567 oppure 0434 123456.", "Telefono"), ["+39 333 1234567", "0434 123456"]);
  for (const no of ["Scadenza 01/12/2026", "Totale 1.234,56 euro", "Pratica 12345", "Importo 0,00"]) assert.deepEqual(trova(no, "Telefono"), [], no);
  assert.ok(Object.keys(DATI).length === 4);
});
const SEGRETO = "SEGRETO-4711";
const copri = (by, i, q) => cercaSegreti(apriB(by).loadPage(i), { q }).flatMap((x) => x.r.map((r) => ({ r })));
test("oscuramento: il dato non resta né nel testo né in nessun oggetto del file, e l'originale non cambia", () => {
  const by = crea([["Nome pubblico", `Codice ${SEGRETO}`], ["Seconda pagina pulita"]]); // risorse condivise fra le pagine
  const con = applicaSegni(apriB(by), { 0: { metti: [{ ...TUTTI[5], txt: `nota con ${SEGRETO}` }] }, 1: { metti: [TUTTI[0], { ...TUTTI[5], txt: `vedi ${SEGRETO}` }] } }).by;
  const d = apriB(con); d.setMetaData("info:Title", SEGRETO); const src = salva(d), copia = src.slice();
  const r = oscura(mupdf, apriB(src), { 0: copri(src, 0, "segreto-4711") }, [SEGRETO]);
  assert.deepEqual(src, copia); assert.equal(r.toccate, 1); assert.equal(r.noteTolte, 2); assert.deepEqual(r.restano, []);
  const z = apriB(r.by); assert.deepEqual(testoDi(z), ["", "Seconda pagina pulita"]);
  assert.ok(!dentro(r.by).includes("4711"), "il dato è rimasto nel file"); assert.ok(!new TextDecoder("latin1").decode(r.by).includes("4711"));
  assert.deepEqual(leggiSegni(z.loadPage(1)).map((o) => o.t), ["evid"], "le annotazioni delle altre pagine restano modificabili");
});
test("oscuramento: i pixel sotto riquadro e pennarello sono neri, il resto no, anche su pagine ruotate", () => {
  for (const ruota of [0, 90, 180, 270]) {
    const by = crea([["Alfa"]], ruota), r = oscura(mupdf, apriB(by), { 0: [{ r: [100, 100, 200, 140] }, { l: [[[300, 300], [450, 300]]], s: 30 }] });
    const p = apriB(r.by).loadPage(0), b = p.getBounds(); assert.deepEqual(b.map(Math.round), apriB(by).loadPage(0).getBounds().map(Math.round));
    const px = p.toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false), v = px.getPixels(), vede = (x, y) => v[y * px.getStride() + x * 3];
    for (const [x, y] of [[102, 102], [198, 138], [150, 120], [375, 300], [300, 312], [456, 300]]) assert.ok(vede(x, y) < 30, `nero in ${x},${y}`);
    for (const [x, y] of [[90, 120], [150, 150], [375, 325], [500, 300]]) assert.ok(vede(x, y) > 220, `bianco in ${x},${y}`);
  }
});
test("oscuramento: testo invisibile dell'OCR, ricerca e avviso di quello che resta", () => {
  const vuote = crea([[], []]), lette = mettiTesto(mupdf, apriB(vuote), { 0: [[{ t: `Codice ${SEGRETO} finale`, x: 0.1, y: 0.2, w: 0.6, h: 0.03 }]], 1: [[{ t: `Ripetuto ${SEGRETO}`, x: 0.1, y: 0.2, w: 0.5, h: 0.03 }]] }).by;
  const segni = copri(lette, 0, SEGRETO); assert.equal(segni.length, 1);
  const r = oscura(mupdf, apriB(lette), { 0: segni }, [SEGRETO]); assert.deepEqual(r.restano, [{ txt: SEGRETO, pagine: [1] }]); assert.equal(testoDi(apriB(r.by))[0], "");
  assert.throws(() => oscura(mupdf, apriB(lette), {}), /Segna prima/);
  for (const rotto of [{ l: [], s: 10 }, { l: [[300, 300]], s: 10 }, { r: [1, 2, NaN, 4] }, { l: [[[1, 2]]] }]) assert.throws(() => oscura(mupdf, apriB(lette), { 0: [rotto] }), /./, "un segno che non si applica deve fermare tutto");
});
test("testi: carattere, stile e colore restano nel PDF, si rileggono e sopravvivono a Unisci ed Estrai", async () => {
  const { FILE, FONT, senza } = await import("../src/lib/caratteri.js"), { readFile, readdir } = await import("node:fs/promises"), G = { R: "400Regular", B: "700Bold", I: "400Regular_Italic", BI: "700Bold_Italic" }, file = {};
  for (const f of FILE) { const [n, s] = f.split("-"), d = new URL(`../node_modules/@expo-google-fonts/${Object.keys(FONT).find((k) => senza(k) === n).toLowerCase().replace(/ /g, "-")}/${G[s]}/`, import.meta.url); file[f] = new Uint8Array(await readFile(new URL((await readdir(d)).find((x) => x.endsWith(".ttf")), d))); }
  const metti = ["Arial", "Times", "Courier", "Carlito", "Caladea", "Montserrat", "Lora", "Caveat"].map((f, i) => ({ t: "testo", f, b: i % 2 === 1, i: i % 3 === 0 && f !== "Caveat", u: i % 4 === 0, a: "scd"[i % 3], c: [0.5, 0.25, 1], corpo: 21, r: [40, 60 + i * 65, 340, 111 + i * 65], txt: `Città ${i}\nè € 5`, g: `Città ${i} è € 5` }));
  const viola = (d, i, y) => { const px = d.loadPage(i).toPixmap([1, 0, 0, 1, 0, 0], mupdf.ColorSpace.DeviceRGB, false), v = px.getPixels(), s = px.getStride(); let n = 0; for (let r = y; r < y + 51; r++) for (let x = 40; x < 340; x++) if (v[r * s + x * 3 + 2] > 180 && v[r * s + x * 3 + 1] < 170) n++; return n; };
  for (const ruota of [0, 90, 180, 270]) {
    const by = applicaSegni(apriB(crea([["Alfa"]], ruota)), { 0: { metti } }, { mupdf, file }).by, l = leggiSegni(apriB(by).loadPage(0));
    l.forEach((o, i) => { for (const k of ["f", "b", "i", "u", "a", "g", "corpo", "txt"]) assert.equal(o[k], metti[i][k], k + " " + metti[i].f); assert.ok(viola(apriB(by), 0, 60 + i * 65) > 100, `${metti[i].f} non si vede, rotazione ${ruota}`); });
    for (const [nome, docs, opz] of [["Unisci", [by, crea([["Tre"]])], {}], ["Estrai pagine", [by], { pagine: [0] }]]) { const r = esegui(mupdf, nome, docs.map(apriB), opz).file[0].by; assert.equal(leggiSegni(apriB(r).loadPage(0))[5].f, "Montserrat", nome); metti.forEach((o, i) => assert.ok(Math.abs(viola(apriB(r), 0, 60 + i * 65) - viola(apriB(by), 0, 60 + i * 65)) < 12, `${nome}: ${o.f} cambia aspetto`)); }
  }
});

test("scritte aggiunte sopra (Markup di Apple, Annota): entrano nel testo, nella ricerca e nei dati sensibili", async () => {
  const { scritteSopra, testoSopra, trovaIn } = await import("../src/lib/pdf-strumenti.js"), d = apriB(crea([["Testo stampato"], ["Seconda"]])), p = d.loadPage(0);
  let a = p.createAnnotation("FreeText"); a.setRect([60, 200, 300, 230]); a.setDefaultAppearance("Helv", 14, [1, 0, 0]); a.setContents("chiamare Mario Rossi"); a.update(); a.getObject().delete("AP");
  a = p.createAnnotation("Text"); a.setRect([60, 100, 80, 120]); a.setContents("nota adesiva"); a.update();
  const by = salva(d), e = apriB(by), q = e.loadPage(0);
  assert.deepEqual(scritteSopra(q).map((x) => x.t), ["nota adesiva", "chiamare Mario Rossi"]); assert.deepEqual(testoSopra(e), ["nota adesiva\nchiamare Mario Rossi", ""]);
  assert.match(esegui(mupdf, "Estrai testo", [apriB(by)], {}).testo, /Testo stampato\n\nnota adesiva\nchiamare Mario Rossi/); assert.equal(trovaIn(q, "mario rossi").length, 1);
  const t = cercaSegreti(q, { dati: ["Nome e cognome"] }); assert.deepEqual(t.map((x) => x.txt), ["Mario Rossi"]); assert.ok(t[0].r[0][1] < 205 && t[0].r[0][3] > 225, "il riquadro copre la scritta");
});
