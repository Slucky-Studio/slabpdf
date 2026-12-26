// Zoom con due dita (gomma, oscura, firma, bordi) e fotocamera che si blocca e si riapre da sola. Solo Chromium.
import * as pw from "playwright"; import assert from "node:assert/strict";
const [url = "http://localhost:8123/slabpdf/", exe] = process.argv.slice(2), foto = process.env.FOTO;
const b = await pw.chromium.launch({ ...(exe && { executablePath: exe }), args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] }), c = await b.newContext({ viewport: { width: 414, height: 820 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await c.newPage(), err = [];
p.on("pageerror", (e) => err.push(e.message)); const d = await c.newCDPSession(p), att = (n) => p.waitForTimeout(n), ok = (t) => console.log("ok  " + t);
const tocchi = (type, l) => d.send("Input.dispatchTouchEvent", { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) });
const pizzica = async (sel, da = 60, a = 210) => { const R = await p.locator(sel).boundingBox(), x = R.x + R.width / 2, y = R.y + R.height / 2, due = (w) => [[x - w / 2, y], [x + w / 2, y]]; await tocchi("touchStart", [due(da)[0]]); await tocchi("touchStart", due(da)); for (let i = 1; i <= 8; i++) await tocchi("touchMove", due(da + ((a - da) * i) / 8)); await tocchi("touchEnd", []); await att(300); };
const largo = async (s) => (await p.locator(s).boundingBox()).width, scatta = async (n) => foto && p.screenshot({ path: `${foto}/${n}.png` });
const attrezzo = async (k) => { if (await p.locator(`#pref [data-s=${k}]`).count()) return p.click(`#pref [data-s=${k}]`); await p.click("#altri"); await att(350); await p.click(`#fb [data-s=${k}]`); };
try {
  await p.goto(url); await p.waitForFunction(() => window.__slab);
  // fotocamera: un fotogramma tutto vuoto non diventa una pagina bianca, e la fotocamera si riapre
  await p.evaluate(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__aperture = 0; navigator.mediaDevices.getUserMedia = (o) => (window.__aperture++, g(o)); });
  await p.click("#home [data-vai=cam]"); await att(3000);
  await p.evaluate(() => { const o = CanvasRenderingContext2D.prototype.drawImage; window.__o = o; CanvasRenderingContext2D.prototype.drawImage = function (s, ...a) { if (s instanceof HTMLVideoElement) return; return o.call(this, s, ...a); }; document.querySelector("#scatto").click(); });
  await att(1200); assert.equal(await p.textContent("#npag"), "0"); assert.ok((await p.evaluate(() => window.__aperture)) >= 2); assert.match(await p.textContent("#nota"), /riapro/); ok("fotogramma vuoto: nessuna pagina bianca, fotocamera riaperta");
  await p.evaluate(() => (CanvasRenderingContext2D.prototype.drawImage = window.__o)); await att(2500); await p.click("#scatto"); await p.waitForFunction(() => +document.querySelector("#npag").textContent >= 1); ok("dopo la riapertura si scatta");
  await att(2500); await p.click("#pila"); await p.waitForFunction(() => __slab.ui.qui === "rev" && !document.querySelector("#rev").classList.contains("attende") && document.querySelector("#dopo").width > 100); await att(1500);
  for (const [k, t] of [["gomma", "gomma"], ["oscura", "oscura"]]) {
    await attrezzo(k); await p.waitForFunction(() => document.querySelector("#gsegno").width > 100); await att(800); const w = await largo("#gtela"), prima = await p.evaluate(() => document.querySelector("#gtela").toDataURL());
    await pizzica("#gbanco"); await att(1500); assert.ok((await largo("#gtela")) > w * 2); assert.equal(await p.evaluate(() => document.querySelector("#gtela").toDataURL()), prima); await scatta(t + "-zoom"); ok(t + ": due dita ingrandiscono senza lasciare segni");
    const R = await p.locator("#gbanco").boundingBox(), x = R.x + R.width / 2, y = R.y + R.height / 2; await tocchi("touchStart", [[x - 60, y]]); for (let i = 1; i <= 8; i++) await tocchi("touchMove", [[x - 60 + 15 * i, y + 4 * i]]); await tocchi("touchEnd", []); await att(3000); assert.notEqual(await p.evaluate(() => document.querySelector("#gtela").toDataURL()), prima); assert.ok((await largo("#gtela")) > w * 2); await scatta(t + "-segno"); ok(t + ": con un dito si lavora da ingranditi");
    await pizzica("#gbanco", 260, 40); assert.ok(Math.abs((await largo("#gtela")) - w) < 2); ok(t + ": si torna alla pagina intera");
    if (k === "gomma") { await p.fill("#gmis", "1"); await p.fill("#gmis", "100"); await p.fill("#gmis", "30"); ok("gomma: grandezza con il cursore"); }
    await p.click("#gfatto"); await p.waitForFunction(() => __slab.ui.qui === "rev"); await att(1500);
  }
  await attrezzo("bordi"); await p.waitForFunction(() => __slab.ui.qui === "bor" && document.querySelector("#segni circle")); await att(500); const t0 = await largo("#tavola"), p0 = await p.getAttribute("#segni polygon", "points"); await pizzica("#area"); assert.ok((await largo("#tavola")) > t0 * 2); assert.equal(await p.getAttribute("#segni polygon", "points"), p0); await scatta("bordi-zoom"); ok("bordi: zoom senza spostare gli angoli");
  await p.click("#bor [data-indietro]"); await att(800);
  await attrezzo("firma"); await p.waitForFunction(() => __slab.ui.qui === "posa"); await p.click("#fdis"); await att(600); const F = await p.locator(".disegno").boundingBox(); await p.mouse.move(F.x + 40, F.y + 60); await p.mouse.down(); await p.mouse.move(F.x + 200, F.y + 40, { steps: 6 }); await p.mouse.move(F.x + 260, F.y + 90, { steps: 6 }); await p.mouse.up(); await p.click("#fok"); await att(500); await p.click("#csi, #fb .pieno"); await p.waitForSelector("#pcarta .fm"); await att(800);
  const l0 = await largo("#ptela"), dove = () => p.$eval("#pcarta .fm", (e) => [parseFloat(e.style.left), parseFloat(e.style.top)]), f0 = await dove(); await pizzica("#pbanco"); assert.ok((await largo("#ptela")) > l0 * 2); assert.deepEqual(await dove(), f0); ok("firma: zoom senza spostarla");
  await pizzica("#pbanco", 200, 120); const m = await p.locator("#pcarta .fm").boundingBox(), prima = await p.locator("#pcarta .fm").boundingBox(), vx = Math.min(380, Math.max(30, m.x + m.width / 2)), vy = Math.min(700, m.y + m.height / 2);
  if (m.x + m.width / 2 === vx && m.y + m.height / 2 === vy) { await tocchi("touchStart", [[vx, vy]]); for (let i = 1; i <= 5; i++) await tocchi("touchMove", [[vx - 8 * i, vy - 6 * i]]); await tocchi("touchEnd", []); await att(300); const ora = await p.locator("#pcarta .fm").boundingBox(); assert.ok(Math.abs(prima.x - ora.x - 40) < 4 && Math.abs(prima.y - ora.y - 30) < 4, JSON.stringify([prima, ora])); ok("firma: da ingranditi segue il dito"); } else console.log("    firma fuori vista dopo lo zoom: trascinamento non provato");
  await scatta("firma-zoom");
  assert.deepEqual(err, []); ok("nessun errore");
} catch (e) { console.log("NO ", e.message.slice(0, 600), err); await scatta("errore"); process.exitCode = 1; }
await b.close();
