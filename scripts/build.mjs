// Costruisce dist/: pagina di prova, worker e motori (nessun binario pesante nel repository).
import { build } from "esbuild";
import { cp, mkdir, rm, readFile, writeFile, access } from "node:fs/promises";
import { createReadStream, createWriteStream } from "node:fs";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { createHash } from "node:crypto";
const nm = "node_modules/", out = "dist/", V = out + "vendor/";
await rm(out, { recursive: true, force: true });
for (const d of ["workers", "vendor/ort", "vendor/modelli", "vendor/tess", "vendor/office", "campioni"]) await mkdir(out + d, { recursive: true });
const base = { bundle: true, minify: true, target: "safari17", logLevel: "warning", legalComments: "none" };
await build({ ...base, entryPoints: ["src/workers/immagini.js"], outfile: out + "workers/immagini.js", format: "iife" });
await build({ ...base, entryPoints: ["src/workers/pdf.js", "src/workers/paddle.js", "src/workers/office.js"], outdir: out + "workers", format: "esm", splitting: true, alias: { "onnxruntime-web": resolve("node_modules/onnxruntime-web/dist/ort.wasm.min.mjs") }, external: ["module", "node:fs", "node:path", "fs", "path", "node:module"] });
await build({ ...base, entryPoints: ["src/web/app.js", "src/web/libreoffice.js"], outdir: out, format: "esm" });
await cp("src/web/index.html", out + "index.html"); await cp("src/web/stile.css", out + "stile.css"); await cp("src/web/manifest.webmanifest", out + "manifest.webmanifest"); await cp("src/web/icone", out + "icone", { recursive: true });
await cp("samples", out + "campioni", { recursive: true });
await cp(nm + "@techstark/opencv-js/dist/opencv.js", V + "opencv.js");
await cp(nm + "mupdf/dist/mupdf-wasm.wasm", V + "mupdf-wasm.wasm");
for (const f of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) await cp(nm + "onnxruntime-web/dist/" + f, V + "ort/" + f);
await cp(nm + "tesseract.js/dist/worker.min.js", V + "tess/worker.min.js");
for (const f of ["tesseract-core-simd-lstm", "tesseract-core-lstm", "tesseract-core-relaxedsimd-lstm"]) await cp(nm + "tesseract.js-core/" + f + ".wasm.js", V + `tess/${f}.wasm.js`);
await cp(nm + "@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz", V + "tess/ita.traineddata.gz");
await cp(nm + "docx-to-pdf-wasm/build/docx-to-pdf.opt.wasm", V + "office/docx-leggero.wasm");
// LibreOffice: la parte pesante viene compressa, il service worker la espande mentre la legge
const lo = nm + "@matbee/libreoffice-converter/";
await cp(lo + "wasm/soffice.worker.js", V + "office/soffice.worker.js");
// di suo prenota fino a 4 GB, più della memoria dell'iPhone XS Max: il tetto scende a 1,25 GB
const sof = await readFile(lo + "wasm/soffice.js", "utf8"), tetto = "maximum:65536,shared:true";
if (sof.split(tetto).length !== 2) throw new Error("soffice.js è cambiato: rivedere il limite di memoria");
await writeFile(V + "office/soffice.js", sof.replace(tetto, "maximum:20480,shared:true"));
await cp(lo + "dist/browser.worker.global.js", V + "office/browser.worker.js");
for (const f of ["soffice.wasm", "soffice.data"]) await pipeline(createReadStream(lo + "wasm/" + f), createGzip({ level: 9 }), createWriteStream(V + "office/" + f + ".gz"));
// modelli OCR: scaricati una volta e verificati
const R = "https://media.githubusercontent.com/media/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr-models/main/", T = "https://raw.githubusercontent.com/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr-models/main/";
const elenco = JSON.parse(await readFile("scripts/modelli.json", "utf8")); await mkdir(".cache", { recursive: true });
for (const { file, da, sha256 } of elenco) {
  const c = ".cache/" + file;
  try { await access(c); } catch { const r = await fetch((file.endsWith(".txt") ? T : R) + da); if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`); await writeFile(c, Buffer.from(await r.arrayBuffer())); }
  const h = createHash("sha256").update(await readFile(c)).digest("hex"); if (h !== sha256) throw new Error(`${file}: impronta diversa (${h})`);
  await cp(c, V + "modelli/" + file);
}
const versione = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
await writeFile(out + "sw.js", (await readFile("src/web/sw.js", "utf8")).replaceAll("__VERSIONE__", versione));
await writeFile(out + "index.html", (await readFile(out + "index.html", "utf8")).replaceAll("__VERSIONE__", versione));
await writeFile(out + "commit.txt", process.env.GITHUB_SHA || "locale");
console.log("dist pronta, versione", versione);
