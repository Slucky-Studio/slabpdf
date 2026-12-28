import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync, readdirSync, existsSync } from "node:fs";
import * as mupdf from "mupdf";
import { FONT, FILE, quattro, senza, registra, togli, leggiFont, fileDi, miei } from "../src/lib/caratteri.js";
import { nuovoInPdf } from "../src/lib/nuovo.js";
const PESO = { R: "400Regular", B: "700Bold", I: "400Regular_Italic", BI: "700Bold_Italic" };
const via = (nome, s) => { const d = `node_modules/@expo-google-fonts/${nome.toLowerCase().replace(/ /g, "-")}/${PESO[s]}/`; return existsSync(d) ? d + readdirSync(d).find((x) => x.endsWith(".ttf")) : null; };
const byte = (nome, s) => new Uint8Array(readFileSync(via(nome, s)));
test("ogni carattere della lista ha i suoi file e le misure giuste", () => {
  assert.ok(Object.keys(FONT).length >= 25);
  for (const [n, f] of Object.entries(FONT)) for (const s of new Set(f.file || [])) { const i = leggiFont(byte(n, s)); if (s === "R" && n !== "Caladea") { assert.ok(Math.abs(i.su - f.su) < 0.01, `${n} su ${i.su}`); assert.ok(Math.abs(i.giu - f.giu) < 0.01, `${n} giu ${i.giu}`); } }
  assert.equal(new Set(FILE).size, FILE.length);
});
test("ogni carattere finisce davvero dentro il PDF", () => {
  const file = {}, nomi = Object.keys(FONT).filter((n) => FONT[n].file);
  for (const n of nomi) FONT[n].file.forEach((s, q) => (file[`${senza(n)}-${["R", "B", "I", "BI"][q]}`] = byte(n, s)));
  for (const n of nomi) {
    const { by } = nuovoInPdf(mupdf, [{ k: "p", r: [{ s: "Perché così è", f: n, c: 14 }] }], file, "x");
    const d = mupdf.Document.openDocument(by, "application/pdf"), p = d.loadPage(0), j = JSON.parse(p.toStructuredText().asJSON());
    assert.match(p.toStructuredText().asText(), /Perché così è/, n);
    const usato = j.blocks[0].lines[0].font.name.replace(/[^a-z]/gi, "").toLowerCase(); assert.ok(usato.includes(senza(n).toLowerCase()), `${n}: ${usato}`);
  }
});
test("un carattere importato si legge, si registra e si toglie", () => {
  const by = byte("Special Elite", "R"), i = leggiFont(by);
  assert.equal(i.stile, "R"); assert.equal(leggiFont(byte("Inter", "BI")).stile, "BI"); assert.equal(leggiFont(byte("Inter", "B")).famiglia, "Inter");
  registra({ nome: "Mio Font", su: i.su, giu: i.giu, file: { R: by } });
  assert.deepEqual(quattro("Mio Font"), Array(4).fill("MioFont-R")); assert.equal(fileDi({ f: "Mio Font", b: true, i: true }), "MioFont-R"); assert.ok(FONT["Mio Font"].piatto && FONT["Mio Font"].dritto);
  togli("Mio Font"); assert.equal(FONT["Mio Font"], undefined); assert.equal(miei.size, 0); assert.equal(fileDi({ f: "Mio Font" }), null);
  assert.throws(() => leggiFont(new TextEncoder().encode("questo non è un carattere")), /non è/);
});
