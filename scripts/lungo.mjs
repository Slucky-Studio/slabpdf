// Collaudo dei documenti lunghi: una fotocamera finta scorre uno scontrino inventato.
import * as pw from "playwright"; import assert from "node:assert/strict"; import * as mupdf from "mupdf";
const [motore = "chromium", url = "http://localhost:8123/slabpdf/", exe] = process.argv.slice(2), foto = process.env.FOTO;
const ctx = await pw[motore].launchPersistentContext("/tmp/slab-lungo" + Date.now(), { ...(exe && { executablePath: exe }), viewport: { width: 414, height: 820 }, deviceScaleFactor: 2, hasTouch: true });
await ctx.addInitScript(() => {
  const d = document.createElement("canvas"); d.width = 900; d.height = 5200; const x = d.getContext("2d"); x.fillStyle = "#eceae6"; x.fillRect(0, 0, 900, 5200); x.fillStyle = "#1b1b1f"; x.font = "34px monospace";
  const nomi = ["Pane", "Latte", "Mele", "Riso", "Olio", "Sale", "Uova", "Farina", "Pomodori", "Caffè", "Biscotti", "Tonno"]; x.fillText("BOTTEGA INVENTATA", 270, 90);
  for (let i = 0; i < 92; i++) x.fillText(`${nomi[(i * 5) % 12]} cod.${(i * 7919 + 13) % 9973}`.padEnd(30) + `${(i * 37) % 19},${String((i * 53) % 100).padStart(2, "0")}`, 60, 170 + i * 52);
  x.fillText("TOTALE EURO 482,17", 250, 5080);
  self.__y = 0; const c = document.createElement("canvas"); c.width = 1500; c.height = 2000; const y = c.getContext("2d");
  const giro = () => { y.fillStyle = self.__intero ? "#a87c52" : "#39342f"; y.fillRect(0, 0, 1500, 2000); if (self.__intero) return y.drawImage(d, 595, 100, 311, 1800); y.drawImage(d, 150, 110 - self.__y * 1.33, 1197, 6916); };
  navigator.mediaDevices.getUserMedia = async () => { giro(); setInterval(giro, 100); return c.captureStream(10); };
});
const pg = ctx.pages()[0] || (await ctx.newPage()), errori = []; pg.on("pageerror", (e) => errori.push(e.message)); pg.setDefaultTimeout(60000);
let k = 0; const scatto = async (n) => { if (foto) { await pg.waitForTimeout(500); await pg.screenshot({ path: `${foto}/L${++k}-${n}.png` }); } };
const ok = (t) => console.log("ok  " + t), n = () => pg.textContent("#npag"), libero = () => pg.waitForFunction(() => !document.querySelector("#fine").disabled);
const vai = async (y) => { await pg.evaluate((y) => (self.__y = y), y); await pg.waitForTimeout(600); };
try {
  await pg.goto(url); await pg.waitForFunction(() => window.__slab && navigator.serviceWorker?.controller); await pg.waitForTimeout(1500);
  await pg.click("#home [data-vai=cam]"); await pg.waitForFunction(() => document.querySelector("#video").videoWidth > 0); await pg.click('.modo button:has-text("Lungo")'); await scatto("vuoto");
  { const b = (q) => pg.locator(q).boundingBox(), v = await b("#cam .vista"), l = await b("#lunghi"), o = await b("#scatto"); assert.ok(v.y + v.height <= l.y && l.y + l.height + 8 <= o.y, JSON.stringify([v, l, o])); ok("i tre tasti non toccano lo scatto"); }
  await pg.click("#scatto"); await libero(); assert.equal(await n(), "1"); ok("primo pezzo");
  await pg.click("#pila"); assert.equal(await n(), "0"); await pg.click("#annullo button"); assert.equal(await n(), "1"); ok("con un pezzo solo la miniatura lo toglie, e si annulla");
  await pg.click("#scatto"); await pg.waitForFunction(() => /stesso punto/.test(document.querySelector("#nota").textContent)); assert.equal(await n(), "1"); ok("lo scatto ripetuto non entra");
  for (const [i, y] of [950, 1900, 2850].entries()) { await vai(y); await pg.click("#scatto"); await libero(); assert.equal(await pg.evaluate(() => __slab.ui.qui), "cam", "chiede di allineare a mano al pezzo " + (i + 2)); assert.equal(await n(), String(i + 2)); }
  await scatto("quattro-pezzi"); ok("quattro pezzi uniti da soli");
  await vai(5200); await pg.click("#scatto"); await pg.waitForFunction(() => __slab.ui.qui === "alli"); await pg.waitForTimeout(800); await scatto("allinea"); const R = await pg.locator("#abanco").boundingBox(); await pg.mouse.move(R.x + R.width / 2, R.y + R.height / 2); await pg.mouse.down(); await pg.mouse.move(R.x + R.width / 2, R.y + R.height / 2 - 30, { steps: 4 }); await pg.mouse.up(); await pg.click("#arifa"); await pg.waitForFunction(() => __slab.ui.qui === "cam"); assert.equal(await n(), "4"); ok("pezzo che non combacia: allineamento a mano o rifare");
  await vai(3750); await pg.click("#scatto"); await libero(); assert.equal(await n(), "5");
  await pg.click("#pila"); await pg.waitForFunction(() => __slab.ui.qui === "alli"); await pg.waitForTimeout(800); await scatto("correggi"); await pg.click("#aok"); await pg.waitForFunction(() => __slab.ui.qui === "cam"); assert.equal(await n(), "5"); ok("correzione dell'ultimo pezzo");
  await pg.click("#rifa"); assert.equal(await n(), "4"); await pg.click("#annullo button"); assert.equal(await n(), "5"); ok("Rifai ultimo si annulla");
  await pg.reload(); await pg.waitForFunction(() => window.__slab); await pg.waitForTimeout(800); await pg.click("#home [data-vai=cam]"); await pg.waitForFunction(() => document.querySelector("#video").videoWidth > 0); await pg.click('.modo button:has-text("Lungo")'); assert.equal(await n(), "5"); ok("i pezzi sopravvivono alla chiusura");
  assert.ok(await pg.evaluate(() => { const v = document.querySelector("#video"), t = v.srcObject.getTracks(); document.querySelector("#fine").click(); return !v.srcObject && t.every((x) => x.readyState === "ended"); }), "Fine: la fotocamera resta accesa"); ok("Fine spegne subito la fotocamera"); await pg.waitForFunction(() => __slab.ui.qui === "rev" && !document.querySelector("#formato").hidden && document.querySelector("#dopo").height > 1500).catch(async (e) => { console.log(await pg.evaluate(() => [__slab.ui.qui, document.querySelector("#nota").textContent, document.querySelector("#formato").hidden, document.querySelector("#dopo").width, document.querySelector("#dopo").height, document.querySelector("#fb").textContent.slice(0, 80)])); throw e; }); await pg.waitForTimeout(1500); await scatto("revisione");
  const dim = await pg.evaluate(() => [document.querySelector("#dopo").width, document.querySelector("#dopo").height]); assert.ok(dim[1] / dim[0] > 2.5, String(dim)); ok("pagina lunga in revisione " + dim.join("x"));
  if (process.env.GRANDE) { await pg.click("#quadro"); await pg.waitForFunction(() => __slab.ui.qui === "big" && [...document.querySelectorAll("#grandi img")].every((i) => i.complete && i.naturalWidth > 300)); const b = await pg.evaluate(async () => { const i = document.querySelector("#grandi img"), c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext("2d").drawImage(i, 0, 0); return c.toDataURL("image/png").split(",")[1]; }); (await import("node:fs")).writeFileSync(process.env.GRANDE, Buffer.from(b, "base64")); await pg.click("#big [data-indietro]"); await pg.waitForTimeout(400); }
  const salva = async (nome) => { await pg.click("[data-f=salva]"); await pg.waitForTimeout(400); await pg.fill("#nm", nome); await pg.click("#nmok"); await pg.waitForFunction((nome) => __slab.ui.qui === "ed" && __slab.A.docs[0].n === nome && document.querySelector("#fogli canvas"), nome, { timeout: 120000 }); return pg.evaluate(() => __slab.A.docs[0].p); };
  const testo = async () => { await pg.waitForFunction(() => { const r = __slab.OCR.testoDoc(__slab.A.docs[0]); return r && !__slab.OCR.inCorso(__slab.A.docs[0]); }, null, { timeout: 240000 }); return pg.evaluate(() => __slab.OCR.testoDoc(__slab.A.docs[0])); };
  assert.equal(await salva("Scontrino lungo"), 1); await scatto("salvata"); let r = await testo(); const t = r.t.join("\n"), codici = Array.from({ length: 92 }, (_, i) => (i * 7919 + 13) % 9973), visti = codici.filter((c) => t.includes("cod." + c) || t.includes(String(c))).length; console.log("    codici letti", visti, "su 92; modo", r.m); assert.ok(visti > 70, t.slice(0, 600)); assert.match(t, /482/); assert.ok(!/(cod\.\d+).{0,12}\1\b/.test(t), "riga letta due volte"); ok("PDF di una pagina lunga, testo letto a fette");
  // una foto sola, scontrino intero su un tavolo di legno
  await pg.evaluate(() => __slab.ui.vai("home")); await pg.click("#home [data-vai=cam]"); await pg.waitForFunction(() => document.querySelector("#video").videoWidth > 0); await pg.click('.modo button:has-text("Lungo")'); await pg.evaluate(() => (self.__intero = true)); await pg.waitForTimeout(600);
  await pg.click("#scatto"); await libero(); await pg.click("#fine"); await pg.waitForFunction(() => __slab.ui.qui === "rev" && document.querySelector("#dopo").height > 800); await pg.waitForTimeout(800); await scatto("una-foto");
  const uno = await pg.evaluate(() => [document.querySelector("#dopo").width, document.querySelector("#dopo").height]); assert.ok(uno[1] / uno[0] > 5 && uno[1] / uno[0] < 6.6, "tavolo non tolto: " + uno); ok("una foto sola: resta solo lo scontrino " + uno.join("x"));
  await pg.evaluate(() => (self.__intero = false)); assert.equal(await salva("Una foto"), 1);
  // scorrimento continuo: la fotocamera scende da sola mentre l'app prende le foto
  await pg.evaluate(() => __slab.ui.vai("home")); await pg.click("#home [data-vai=cam]"); await pg.waitForFunction(() => document.querySelector("#video").videoWidth > 0); await pg.click('.modo button:has-text("Lungo")'); await vai(0);
  await pg.click("#scorri"); await pg.waitForTimeout(800); await scatto("scorre");
  for (let y = 0; y <= 3750; y += 75) { await pg.evaluate((y) => (self.__y = y), y); await pg.waitForTimeout(350); }
  await pg.waitForTimeout(2500); await pg.evaluate(() => new MutationObserver(() => { if (document.querySelector("#scor")) self.__spenta ??= !document.querySelector("#video").srcObject; }).observe(document.querySelector("#fb"), { childList: true, subtree: true })); await pg.click("#scorri");
  await pg.waitForFunction(() => __slab.ui.qui === "rev" && document.querySelector("#dopo").height > 1500); await pg.waitForTimeout(2500);
  const sc = await pg.evaluate(() => [document.querySelector("#dopo").width, document.querySelector("#dopo").height]); assert.ok(sc[1] / sc[0] > 5, "incompleto: " + sc); ok(`scorrimento continuo: pagina ${sc.join("x")}`); assert.equal(await pg.evaluate(() => self.__spenta), true, "dopo Ferma la fotocamera resta accesa"); ok("dopo Ferma la fotocamera è spenta mentre unisce");
  assert.equal(await salva("Scorso"), 1); { const t = (await testo()).t.join("\n"), visti = Array.from({ length: 92 }, (_, i) => (i * 7919 + 13) % 9973).filter((c) => t.includes(String(c))).length; assert.ok(visti > 70 && /482/.test(t), "letti " + visti); ok("scorrimento: codici letti " + visti + " su 92"); }
  // altra volta: stessa scansione divisa in A4
  await pg.evaluate(() => __slab.ui.vai("home")); await pg.click("#home [data-vai=cam]"); await pg.waitForFunction(() => document.querySelector("#video").videoWidth > 0); await pg.click('.modo button:has-text("Lungo")');
  for (const y of [0, 950, 1900]) { await vai(y); await pg.click("#scatto"); await libero(); }
  await pg.click("#fine"); await pg.waitForFunction(() => __slab.ui.qui === "rev" && !document.querySelector("#formato").hidden); await pg.click("#formato"); assert.match(await pg.textContent("#nomeformato"), /A4/); await pg.waitForTimeout(800); const p = await salva("Scontrino A4"); assert.ok(p >= 2, "pagine " + p); ok(`diviso in ${p} fogli A4`);
  assert.deepEqual(errori, []); ok("nessun errore");
} catch (e) { console.log("NO ", e.message); await scatto("errore"); process.exitCode = 1; }
await ctx.close();
