// Revisione (numeri, sfogliare col dito, ingrandire con due dita), testo in Annota e «Annulla»: tocchi veri.
import * as pw from "playwright"; import * as mupdf from "mupdf"; import assert from "node:assert/strict";
const [motore = "chromium", url = "http://localhost:8123/slabpdf/", exe] = process.argv.slice(2), foto = process.env.FOTO;
const ctx = await pw[motore].launchPersistentContext("/tmp/slab-sf-" + Date.now(), { ...(exe && { executablePath: exe }), viewport: { width: 414, height: 896 }, deviceScaleFactor: 2, hasTouch: true, isMobile: motore === "chromium" });
const pg = ctx.pages()[0] || (await ctx.newPage()), errori = []; pg.on("pageerror", (e) => errori.push(e.message)); pg.setDefaultTimeout(40000);
const att = (t) => pg.waitForTimeout(t), ok = (t) => console.log("ok  " + t), scatto = async (n) => { if (foto) { await att(450); await pg.screenshot({ path: `${foto}/${n}.png` }); } };
const cdp = motore === "chromium" ? await ctx.newCDPSession(pg) : null;
const tocca = (type, ...p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
const scorri = async (x, y, x2) => { await tocca("touchStart", [x, y]); for (let i = 1; i <= 8; i++) { await tocca("touchMove", [x + ((x2 - x) * i) / 8, y]); await att(16); } await tocca("touchEnd"); await att(900); };
const centro = async (s) => { const r = await pg.locator(s).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
const crea = () => { const d = new mupdf.PDFDocument(), r = d.addObject({ Font: { F1: d.addSimpleFont(new mupdf.Font("Helvetica")) } }); d.insertPage(-1, d.addPage([0, 0, 595, 842], 0, r, "BT /F1 26 Tf 60 760 Td (Documento di prova) Tj ET")); return Buffer.from(d.saveToBuffer("").asUint8Array().slice()); };
try {
  await pg.goto(url); await pg.waitForFunction(() => window.__slab); await att(1500);
  let ch = pg.waitForEvent("filechooser"); await pg.click("[data-f=importa] >> visible=true"); await (await ch).setFiles(["samples/foto.jpg", "samples/foto-curva.jpg", "samples/foto.jpg"]);
  await pg.waitForFunction(() => __slab.ui.qui === "rev" && document.querySelector("#dopo").width > 400, null, { timeout: 90000 }); await att(2500);
  const tit = () => pg.textContent("#titrev"), [fg, fila] = [await pg.locator("#quadro").boundingBox(), await pg.locator("#fila").boundingBox()];
  assert.ok(fila.y >= fg.y + fg.height, "i numeri devono stare sotto la pagina"); const b1 = await pg.locator("#fila button").first().boundingBox(), b3 = await pg.locator("#fila button").last().boundingBox(); assert.ok(Math.abs((b1.x + b3.x + b3.width) / 2 - 207) < 3, "numeri al centro");
  assert.notEqual(await pg.evaluate(() => getComputedStyle(document.querySelector("#fila [aria-pressed=true]")).backgroundColor), "rgb(255, 255, 255)"); await scatto("revisione"); ok("numeri sotto la pagina, al centro, selezionato blu");
  if (cdp) {
    const [x, y] = await centro("#quadro");
    await pg.click("#fila [data-i='0']"); await att(900); await scorri(x + 100, y, x - 100); assert.match(await tit(), /2 di 3/); await scorri(x + 100, y, x - 100); assert.match(await tit(), /3 di 3/); await scorri(x + 100, y, x - 100); assert.match(await tit(), /3 di 3/);
    await scorri(x - 100, y, x + 100); assert.match(await tit(), /2 di 3/); assert.equal(await pg.evaluate(() => __slab.ui.qui), "rev", "sfogliare non deve tornare indietro né aprire l'anteprima"); ok("sfoglia col dito dentro il riquadro");
  }
  await pg.click("#quadro"); await pg.waitForFunction(() => __slab.ui.qui === "big" && [...document.querySelectorAll("#grandi img")].every((i) => i.complete && i.naturalWidth > 800), null, { timeout: 90000 }); await att(500);
  const largo = () => pg.evaluate(() => document.querySelector("#grandi img").getBoundingClientRect().width), l0 = await largo();
  if (cdp) {
    const due = async (a, b) => { await tocca("touchStart", [207 - a, 450], [207 + a, 450]); for (let i = 1; i <= 8; i++) { const d = a + ((b - a) * i) / 8; await tocca("touchMove", [207 - d, 450], [207 + d, 450]); await att(16); } await tocca("touchEnd"); await att(400); };
    await due(40, 120); assert.ok((await largo()) > l0 * 2.5, "due dita non ingrandiscono"); await scatto("zoom");
    const prima = await pg.evaluate(() => document.querySelector("#big").scrollLeft); await scorri(300, 500, 80); assert.ok((await pg.evaluate(() => document.querySelector("#big").scrollLeft)) > prima, "ingrandita non si sposta"); assert.equal(await pg.evaluate(() => __slab.ui.qui), "big");
    await due(150, 30); assert.ok(Math.abs((await largo()) - l0) < 2, "non torna normale"); ok("anteprima: due dita ingrandiscono, si sposta, si torna indietro");
  }
  await pg.click("#big [data-indietro]"); await att(500);
  // Annulla resta anche se intanto compare un messaggio o si apre un foglio
  await pg.evaluate(() => __slab.ui.vai("home")); await att(400);
  ch = pg.waitForEvent("filechooser"); await pg.click("[data-f=importa] >> visible=true"); await (await ch).setFiles([{ name: "Prova.pdf", mimeType: "application/pdf", buffer: crea() }]); await pg.waitForFunction(() => document.querySelector("#fogli canvas"));
  const quanti = () => pg.evaluate(() => __slab.A.docs.length), elimina = async () => { await pg.click("[data-f=azioni]"); await att(350); await pg.click("#z3"); await att(600); };
  const n = await quanti(); await elimina(); assert.equal(await quanti(), n - 1); await pg.click("[data-f=cerca]"); await att(500); await pg.click("#fb [data-chiudi]"); await att(400); await pg.evaluate(async () => (await import("./ui.js").catch(() => null))?.nota?.("x"));
  await att(5000); await scatto("annulla"); await pg.click("#annullo button"); await att(500); assert.equal(await quanti(), n); ok("Annulla: resta dopo aver aperto un foglio, funziona anche dopo 6 secondi");
  await pg.click("#docs .doc"); await att(600); await elimina(); await pg.reload(); await pg.waitForFunction(() => window.__slab); await att(1500); assert.equal(await pg.locator("#annullo.on").count(), 1); await pg.click("#annullo button"); await att(500); assert.equal(await quanti(), n); ok("Annulla: anche se l'app si ricarica subito"); await pg.click("#fb [data-chiudi]"); await att(500);
  await pg.click("#docs .doc"); await att(600); await elimina(); await att(11800); assert.equal(await pg.locator("#annullo.on").count(), 0); await pg.reload(); await pg.waitForFunction(() => window.__slab); await att(1500); assert.equal(await quanti(), n - 1); ok("scaduto il tempo, eliminato davvero"); await pg.click("#fb [data-chiudi]"); await att(500);
  // Testo: cambiando grandezza la pagina non si muove e il cursore resta nel testo
  ch = pg.waitForEvent("filechooser"); await pg.click("[data-f=importa] >> visible=true"); await (await ch).setFiles([{ name: "Nota.pdf", mimeType: "application/pdf", buffer: crea() }]); await pg.waitForFunction(() => document.querySelector("#fogli canvas"));
  await pg.click("[data-f=annota]"); await pg.waitForFunction(() => __slab.ui.qui === "segna" && !document.querySelector("#scarta").hidden); await att(800); await pg.click('#satt button:has-text("Testo")'); await att(300);
  const [sx, sy] = await centro("#scarta"); await pg.touchscreen.tap(sx - 60, sy); await pg.waitForSelector("#stx"); await pg.keyboard.type("Ciao"); await att(400);
  const stato = () => pg.evaluate(() => ({ t: document.querySelector("#scarta").style.transform, f: document.activeElement?.id, v: document.querySelector("#stx")?.value, c: +document.querySelector('[data-fo="corpi"]').textContent })), a = await stato();
  const su = async (s) => { const [x, y] = await centro(s); await pg.touchscreen.tap(x, y); };
  for (let i = 0; i < 6; i++) await su('[data-fo="piu"]'); for (let i = 0; i < 2; i++) await su('[data-fo="meno"]'); await att(400); const b = await stato();
  assert.equal(b.c, a.c + 4); assert.equal(b.t, a.t, "la pagina si è mossa"); assert.equal(b.f, "stx", "tastiera persa"); assert.equal(b.v, "Ciao");
  await su('[data-fo="b"]'); await att(300); assert.equal((await stato()).f, "stx"); assert.equal(await pg.getAttribute('[data-fo="b"]', "aria-pressed"), "true"); await scatto("testo"); ok("testo: + e − non muovono la pagina e non chiudono la tastiera");
  assert.deepEqual(errori, []); console.log("FINE");
} catch (e) { console.log("NO ", e.message); await pg.screenshot({ path: "/tmp/pr/errore.png" }); process.exitCode = 1; } finally { await ctx.close(); }
