// Costruisce dist/: pagina di prova, worker e motori (nessun binario pesante nel repository).
import { build } from "esbuild";
import { cp, mkdir, rm, readFile, writeFile, access, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
const nm = "node_modules/", out = "dist/", V = out + "vendor/";
await rm(out, { recursive: true, force: true });
for (const d of ["workers", "vendor/ort", "vendor/modelli", "vendor/tess", "vendor/office", "campioni", "prove"]) await mkdir(out + d, { recursive: true });
const base = { bundle: true, minify: true, target: "safari17", logLevel: "warning", legalComments: "none" };
await build({ ...base, entryPoints: ["src/workers/immagini.js"], outfile: out + "workers/immagini.js", format: "iife" });
await build({ ...base, entryPoints: ["src/workers/pdf.js", "src/workers/paddle.js"], outdir: out + "workers", format: "esm", splitting: true, alias: { "onnxruntime-web": resolve("node_modules/onnxruntime-web/dist/ort.wasm.min.mjs") }, external: ["module", "node:fs", "node:path", "fs", "path", "node:module"] });
await build({ ...base, entryPoints: ["src/app/app.js"], outdir: out, format: "esm", splitting: true, chunkNames: "pezzi/[name]-[hash]" });
await build({ ...base, entryPoints: ["src/prove/prove.js"], outdir: out + "prove", format: "esm" });
for (const [da, a] of [["app/index.html", "index.html"], ["app/stile.css", "stile.css"], ["app/tema.js", "tema.js"], ["prove/index.html", "prove/index.html"], ["prove/prove.css", "prove/prove.css"], ["web/manifest.webmanifest", "manifest.webmanifest"], ["web/icone", "icone"]]) await cp("src/" + da, out + a, { recursive: true });
await cp(nm + "@fontsource-variable/onest/files/onest-latin-wght-normal.woff2", V + "onest.woff2");
await cp("samples", out + "campioni", { recursive: true });
await cp(nm + "@techstark/opencv-js/dist/opencv.js", V + "opencv.js");
await cp(nm + "scanic-ml/dist/doccornernet_lean.bin", V + "foglio.bin");
await cp(nm + "mupdf/dist/mupdf-wasm.wasm", V + "mupdf-wasm.wasm");
for (const f of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) await cp(nm + "onnxruntime-web/dist/" + f, V + "ort/" + f);
await cp(nm + "tesseract.js/dist/worker.min.js", V + "tess/worker.min.js");
for (const f of ["tesseract-core-simd-lstm", "tesseract-core-lstm", "tesseract-core-relaxedsimd-lstm"]) await cp(nm + "tesseract.js-core/" + f + ".wasm.js", V + `tess/${f}.wasm.js`);
await cp(nm + "@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz", V + "tess/ita.traineddata.gz");
for (const n of ["Carlito", "Caladea"]) for (const [s, d] of [["R", "400Regular"], ["B", "700Bold"], ["I", "400Regular_Italic"], ["BI", "700Bold_Italic"]]) await cp(`${nm}@expo-google-fonts/${n.toLowerCase()}/${d}/${n}_${d}.ttf`, `${V}office/${n}-${s}.ttf`);
for (const [n, l] of [["Lora", [["R", "400Regular"], ["B", "700Bold"], ["I", "400Regular_Italic"], ["BI", "700Bold_Italic"]]], ["Montserrat", [["R", "400Regular"], ["B", "700Bold"], ["I", "400Regular_Italic"], ["BI", "700Bold_Italic"]]], ["Caveat", [["R", "400Regular"], ["B", "700Bold"]]]]) for (const [s, d] of l) await cp(`${nm}@expo-google-fonts/${n.toLowerCase()}/${d}/${n}_${d}.ttf`, `${V}office/${n}-${s}.ttf`);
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
// il guscio: tutto quello che serve per aprire l'app senza rete (i motori grandi stanno in vendor/, a parte)
const guscio = ["./", "app.js", "stile.css", "tema.js", "manifest.webmanifest", "icone/icona-180.png", "icone/icona-512.png"]; for (const d of ["pezzi", "workers"]) for (const f of await readdir(out + d).catch(() => [])) guscio.push(`${d}/${f}`);
for (const f of ["sw.js"]) await writeFile(out + f, (await readFile("src/web/" + f, "utf8")).replaceAll("__VERSIONE__", versione).replace("__GUSCIO__", JSON.stringify(guscio)));
for (const f of ["index.html", "prove/index.html"]) await writeFile(out + f, (await readFile(out + f, "utf8")).replaceAll("__VERSIONE__", versione));
await writeFile(out + "commit.txt", process.env.GITHUB_SHA || "locale");
console.log("dist pronta, versione", versione);
