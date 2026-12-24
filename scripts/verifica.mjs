// Dopo la pubblicazione: apre il sito vero e lancia le prove con WebKit (il motore di Safari) e Chromium.
import * as pw from "playwright";
const [motore, url, commit] = process.argv.slice(2), avviso = (tipo, t) => console.log(`::${tipo} title=${motore}::${t.replace(/\r?\n/g, " ")}`);
for (let i = 0; ; i++) { const t = await fetch(url + "commit.txt?" + Date.now()).then((r) => r.ok ? r.text() : "").catch(() => ""); if (!commit || t.trim() === commit) break; if (i > 20) { avviso("error", "il sito pubblicato non è questa versione: controllare Settings, Pages, Source = GitHub Actions"); process.exit(1); } await new Promise((r) => setTimeout(r, 6000)); }
// profilo su disco: in una finestra privata WebKit non concede l'archivio dei file
const b = await pw[motore].launchPersistentContext("/tmp/profilo-" + motore, { viewport: { width: 414, height: 896 }, deviceScaleFactor: 2 }), pg = b.pages()[0] || await b.newPage();
pg.on("pageerror", (e) => avviso("warning", "errore di pagina: " + e.message));
await pg.goto(url); await pg.waitForTimeout(5000);
const lancia = async (id, attesa, ms) => { await pg.click(id); await pg.waitForFunction(attesa, null, { timeout: ms }).catch((e) => avviso("warning", `${id}: ${e.message.slice(0, 200)}`)); };
await lancia("#avvia", () => document.querySelector("#avvia").textContent === "Ripeti le prove", 360000);
if (process.argv[5] !== "breve") await lancia("#libre", () => !document.querySelector("#libre").disabled, 240000);
const e = Object.values(await pg.evaluate(() => JSON.parse(localStorage.getItem("slab-m0") || "{}").esiti || {})); let no = 0;
for (const r of e) { if (r.stato === "no") no++; console.log(r.stato, r.titolo, r.testo); }
for (let i = 0; i < e.length; i += 5) avviso("notice", e.slice(i, i + 5).map((r) => `[${r.stato}] ${r.titolo}: ${r.testo}`).join(" || "));
await b.close(); process.exit(no || !e.length ? 1 : 0);
