import test from "node:test"; import assert from "node:assert/strict"; import * as mupdf from "mupdf"; import forge from "node-forge";
import { execFileSync } from "node:child_process"; import { mkdtempSync, writeFileSync, readFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { creaCertificato, apriCertificato, firmaPdf } from "../src/lib/firma.js";
import { apri, testoDi, intoccabile, haFirme } from "../src/lib/pdf-strumenti.js";
function crea(n, ruota = 0, opz = "compress", scritta = "Contratto") { const d = new mupdf.PDFDocument(), r = d.addObject({ Font: { F1: d.addSimpleFont(new mupdf.Font("Helvetica")) } }); for (let i = 1; i <= n; i++) d.insertPage(-1, d.addPage([0, 0, 595, 842], ruota, r, scritta ? `BT /F1 18 Tf 60 780 Td (${scritta} ${i}) Tj ET` : "")); return d.saveToBuffer(opz).asUint8Array().slice(); }
const pm = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 120, 40], false); pm.clear(0); const png = pm.asPNG();
const lat = (b) => new TextDecoder("latin1").decode(b);
const P = "prova-123";
const p12 = await creaCertificato({ nome: "Nicolò Prova", password: P });
/** Ricostruisce dal PDF i byte firmati e la busta di ogni firma, come farebbe un programma di verifica. */
function firme(pdf) {
  return [...lat(pdf).matchAll(/\/ByteRange\s*\[\s*0 (\d+) (\d+) (\d+)\s*\]/g)].map((m) => {
    const [a, b, c] = m.slice(1).map(Number); const esa = lat(pdf.subarray(a + 1, b - 1));
    const firmati = Buffer.concat([pdf.subarray(0, a), pdf.subarray(b, b + c)]);
    const tutto = Buffer.from(esa, "hex"), n = tutto[1] & 0x80 ? tutto[1] & 0x7f : 0, lungo = n ? 2 + n + [...tutto.subarray(2, 2 + n)].reduce((t, v) => t * 256 + v, 0) : 2 + tutto[1];
    return { firmati, cms: tutto.subarray(0, lungo), fine: b + c };
  });
}
const openssl = (() => { try { execFileSync("openssl", ["version"]); return true; } catch { return false; } })();
/** Verifica con OpenSSL (programma esterno): firma e impronta devono tornare. */
function verifica({ firmati, cms }) {
  const d = mkdtempSync(join(tmpdir(), "firma-")); writeFileSync(join(d, "c"), firmati); writeFileSync(join(d, "s"), cms);
  const o = (...a) => execFileSync("openssl", a, { stdio: "pipe" }), comune = ["-verify", "-binary", "-inform", "DER", "-in", join(d, "s"), "-content", join(d, "c"), "-out", join(d, "o")];
  o("cms", ...comune, "-noverify");
  // PAdES: anche l'attributo che lega la firma al certificato (vuole la catena, qui presa dalla busta)
  writeFileSync(join(d, "ca"), o("pkcs7", "-inform", "DER", "-in", join(d, "s"), "-print_certs"));
  o("cms", ...comune, "-cades", "-CAfile", join(d, "ca"), "-partial_chain", "-purpose", "any");
  return readFileSync(join(d, "o")).length === firmati.length;
}

test("certificato: si crea, si riapre solo con la sua password, dice chi è", () => {
  const c = apriCertificato(p12, P); assert.equal(c.nome, "Nicolò Prova"); assert.equal(c.emittente, "Nicolò Prova"); assert.equal(c.autofirmato, true);
  assert.ok(c.scade.getFullYear() >= new Date().getFullYear() + 5);
  assert.throws(() => apriCertificato(p12, "sbagliata"), /Password del certificato sbagliata/);
  assert.throws(() => apriCertificato(new Uint8Array([1, 2, 3]), P), /p12/);
});
test("firma: valida per OpenSSL, l'originale resta in testa, ogni modifica si scopre", { skip: !openssl }, async () => {
  const by = crea(2), out = await firmaPdf(mupdf, by, { p12, password: P, pag: 1, png });
  assert.deepEqual(out.subarray(0, by.length), by, "i byte di prima non si toccano");
  const [f] = firme(out); assert.equal(f.fine, out.length, "la firma copre tutto il file"); assert.ok(verifica(f));
  const d = apri(mupdf, out); assert.ok(haFirme(d)); assert.ok(intoccabile(d)); assert.match(testoDi(d)[0], /Contratto 1/);
  const rotto = Buffer.from(f.firmati); rotto[rotto.indexOf("Catalog")] ^= 1; assert.throws(() => verifica({ ...f, firmati: rotto }));
});
test("seconda firma: la prima resta valida; file con oggetti compressi", { skip: !openssl }, async () => {
  const uno = await firmaPdf(mupdf, crea(1, 0, "compress,objstms"), { p12, password: P, png });
  const altro = await creaCertificato({ nome: "Seconda Persona", password: "altra-pw" });
  const due = await firmaPdf(mupdf, uno, { p12: altro, password: "altra-pw", png, y: 0.5 });
  assert.deepEqual(due.subarray(0, uno.length), uno);
  const l = firme(due); assert.equal(l.length, 2); assert.ok(l.every(verifica)); assert.equal(l[0].fine, uno.length);
});
test("firma: il timbro finisce dove lo si vede, anche su pagine ruotate", async () => {
  for (const ruota of [0, 90, 180, 270]) {
    const out = await firmaPdf(mupdf, crea(1, ruota, "compress", ""), { p12, password: P, png, x: 0.7, y: 0.8, w: 0.3 }), d = apri(mupdf, out);
    const q = d.loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true), s = q.getPixels(), W = q.getWidth(), H = q.getHeight();
    let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let y = Math.round(H * 0.3); y < H; y++) for (let x = 0; x < W; x++) if (s[y * q.getStride() + x * 3] < 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    assert.ok(Math.abs((x0 + x1) / 2 / W - 0.7) < 0.01 && Math.abs((y0 + y1) / 2 / H - 0.8) < 0.01, `posizione con ${ruota}`);
    assert.ok(Math.abs((x1 - x0) / W - 0.3) < 0.01 && x1 - x0 > 2 * (y1 - y0), `il timbro è girato con ${ruota}`);
  }
});
test("certificati .p12 fatti da OpenSSL, moderni e vecchi, con la catena", { skip: !openssl }, async () => {
  const d = mkdtempSync(join(tmpdir(), "p12-")), f = (n) => join(d, n), o = (...a) => execFileSync("openssl", a, { stdio: "pipe" });
  writeFileSync(f("est"), "basicConstraints=CA:FALSE\nkeyUsage=nonRepudiation\n");
  o("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", f("ca.key"), "-out", f("ca.pem"), "-days", "30", "-subj", "/CN=Ente di prova");
  o("req", "-newkey", "rsa:2048", "-nodes", "-keyout", f("u.key"), "-out", f("u.csr"), "-subj", "/CN=Mario Rossi");
  o("x509", "-req", "-in", f("u.csr"), "-CA", f("ca.pem"), "-CAkey", f("ca.key"), "-CAcreateserial", "-out", f("u.pem"), "-days", "30", "-extfile", f("est"));
  for (const [nome, extra] of [["nuovo", []], ["vecchio", ["-legacy"]]]) {
    o("pkcs12", "-export", ...extra, "-inkey", f("u.key"), "-in", f("u.pem"), "-certfile", f("ca.pem"), "-out", f(nome), "-passout", "pass:abc123");
    const p = new Uint8Array(readFileSync(f(nome))), c = apriCertificato(p, "abc123");
    assert.equal(c.nome, "Mario Rossi"); assert.equal(c.emittente, "Ente di prova"); assert.equal(c.autofirmato, false); assert.equal(c.catena.length, 1);
    const [s] = firme(await firmaPdf(mupdf, crea(1), { p12: p, password: "abc123", png })); assert.ok(verifica(s), nome);
  }
});
test("firma: rifiuta certificato scaduto e PDF protetto", async () => {
  await assert.rejects(firmaPdf(mupdf, crea(1), { p12, password: P, png, adesso: new Date(2100, 0, 1) }), /scaduto/);
  await assert.rejects(firmaPdf(mupdf, crea(1, 0, "encrypt=aes-256,user-password=x,owner-password=x"), { p12, password: P, png }), /PASSWORD|protetto/);
});
