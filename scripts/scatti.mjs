// Collaudo dello scatto automatico: una fotocamera finta mostra fogli inventati, uno dopo l'altro nello stesso punto.
import * as pw from "playwright"; import assert from "node:assert/strict";
const [motore = "chromium", url = "http://localhost:8123/slabpdf/", exe] = process.argv.slice(2), foto = process.env.FOTO, FOGLI = +process.env.FOGLI || 8, solo = process.env.MISURA;
const ctx = await pw[motore].launchPersistentContext("/tmp/slab-scatti" + Date.now(), { ...(exe && { executablePath: exe }), viewport: { width: 414, height: 820 }, deviceScaleFactor: 2, hasTouch: true });
await ctx.addInitScript(() => {
  const W = 3024, H = 4032, c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"), P = "casa contratto euro pagamento data firma articolo comma presente parte tenuto servizio".split(" ");
  let s = 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, f = document.createElement("canvas"); f.width = 2000; f.height = 2828; const y = f.getContext("2d");
  const scrivi = (n) => { s = n * 977 + 5; y.fillStyle = "#f2f0ec"; y.fillRect(0, 0, 2000, 2828); y.fillStyle = "#1b1b1f"; y.font = "bold 90px Arial"; y.fillText("Foglio inventato " + n, 180, 260); y.font = "44px Arial"; for (let i = 0; i < 30; i++) { let t = ""; for (let k = 0, q = 3 + rnd() * 8; k < q; k++) t += P[(rnd() * 12) | 0] + " "; y.fillText(t, 180, 420 + i * 76, 1640); } };
  self.__n = 1; let fatto = 0, t0 = 0;
  const giro = () => {
    const via = self.__via; if (fatto !== self.__n) { scrivi(self.__n); fatto = self.__n; } const t = performance.now() - t0, q = 5 * Math.sin(t / 170), r = 4 * Math.cos(t / 230); // la mano trema appena
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#4a3b30"; x.fillRect(0, 0, W, H); x.setTransform(1, 0.02, -0.015, 1, 480 + q, 560 + r); x.drawImage(f, 0, 0); if (via) { x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#c79a7c"; x.fillRect(900, 1500, 1700, 2600); } // una mano sul foglio
  };
  navigator.mediaDevices.getUserMedia = async () => { giro(); setInterval(giro, 66); return c.captureStream(15); };
});
const pg = ctx.pages()[0] || (await ctx.newPage()), errori = []; pg.on("pageerror", (e) => errori.push(e.message)); pg.setDefaultTimeout(30000);
const ok = (t) => console.log("ok  " + t), aspetta = (n, ms) => pg.waitForFunction((n) => +document.querySelector("#npag").textContent >= n, n, { timeout: ms, polling: 30 }).then(() => true, () => false);
try {
  await pg.goto(url); await pg.waitForFunction(() => window.__slab && navigator.serviceWorker?.controller); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { const i = document.querySelector("#pila img"), n = document.querySelector("#npag"); self.__t = { n: [], i: [] }; new MutationObserver(() => self.__t.i.push(performance.now())).observe(i, { attributes: true, attributeFilter: ["src"] }); new MutationObserver(() => { const v = +n.textContent; if (v !== self.__u) { self.__u = v; self.__t.n.push(performance.now()); } }).observe(n, { childList: true, characterData: true, subtree: true }); });
  await pg.click("#home [data-vai=cam]"); let presi = 0; const tempi = [];
  for (let n = 1; n <= FOGLI; n++) {
    const t = Date.now(); if (await aspetta(presi + 1, n === 1 ? 20000 : 6000)) { presi++; tempi.push(Date.now() - t); } else console.log("    foglio " + n + " non preso da solo");
    if (n === 2 && foto) await pg.screenshot({ path: foto + "/scatti.png" });
    await pg.waitForTimeout(700); if (n % 2) { await pg.evaluate(() => (self.__via = true)); await pg.waitForTimeout(500); } if (n < FOGLI) await pg.evaluate((n) => { self.__n = n; self.__via = false; }, n + 1);
  }
  const doppi = await pg.textContent("#npag"); console.log(`    presi ${presi} su ${FOGLI}, pagine ${doppi}; attesa per foglio (ms): ${tempi.join(" ")}`);
  await pg.waitForTimeout(3000); assert.ok(+(await pg.textContent("#npag")) <= FOGLI, "lo stesso foglio è stato preso due volte");
  const m = await pg.evaluate(() => { const { n, i } = self.__t; return n.filter((t) => t).map((t, k) => { const l = i.filter((z) => z >= t - 5 && z < (n[k + 1] || 1e12)); return l.length ? [Math.round(l[0] - t), Math.round(l[l.length - 1] - t)] : null; }); }); console.log("    miniatura: prima e ultima versione, ms dallo scatto: " + m.map((v) => (v ? v.join("/") : "-")).join("  "));
  if (!solo) { assert.equal(presi, FOGLI); ok("scatto automatico: tutti i fogli, uno sull'altro, senza toccare niente"); await pg.click("#pila"); await pg.waitForFunction((n) => __slab.ui.qui === "rev" && !document.querySelector("#rev").classList.contains("attende") && document.querySelector("#dopo").dataset.pagina === String(n - 1), FOGLI); if (foto) await pg.screenshot({ path: foto + "/scatti-rev.png" });
    await pg.reload(); await pg.waitForSelector("#rp"); assert.match(await pg.textContent("#fb"), new RegExp(FOGLI + " pagine")); await pg.waitForTimeout(400); await pg.click("#rp"); await pg.waitForFunction(() => document.querySelector("#dopo").width > 400); ok("la bozza torna intera dopo la chiusura");
    await pg.click("[data-f=salva]"); await pg.waitForTimeout(400); await pg.fill("#nm", "Tanti fogli"); await pg.click("#nmok"); await pg.waitForFunction(() => __slab.ui.qui === "ed" && document.querySelector("#fogli canvas"), null, { timeout: 60000 + FOGLI * 6000 }); assert.equal(await pg.evaluate(() => __slab.A.docs[0].p), FOGLI); ok(`salvato un documento di ${FOGLI} pagine`); assert.deepEqual(errori, []); ok("nessun errore"); }
} catch (e) { console.log("NO ", e.message, errori); if (foto) await pg.screenshot({ path: foto + "/scatti-errore.png" }).catch(() => {}); process.exitCode = 1; }
await ctx.close();
