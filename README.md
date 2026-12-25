# SlabPDF

PWA privata per iPhone: scanner di documenti e strumenti PDF, tutto elaborato sul telefono.

**Stato: M1.** Funzionano: archivio e cartelle, lettore, importazione, condivisione, scanner di base (ricerca del foglio, scatto automatico, sei filtri, più pagine), 18 strumenti PDF, copia di sicurezza, uso senza rete. Nell'app compaiono solo gli strumenti che funzionano.

**Mancano:** correzione manuale degli angoli e pagine curve (M2), lettura del testo con PDF ricercabile (M4), annotazioni, firma e oscuramento (M6), Word ed Excel (M7), firma digitale e confronto (M8).

- Nel repository c'è solo codice. I campioni in `samples/` sono inventati: **mai documenti veri**, il repository è pubblico.
- Nessuna richiesta verso altri siti: la impone una Content-Security-Policy.

## Comandi
`npm ci`, `npm test`, `npm run build`, `npm run serve` (http://localhost:8123/slabpdf/). Ogni push su `main` prova, pubblica su GitHub Pages e collauda il sito vero con WebKit e Chromium (`scripts/collaudo.mjs`).

## Dove sta cosa
- `src/app/`: app. `archivio.js` (IndexedDB), `scanner.js`, `strumenti.js` (catalogo), `gesti.js` (pressione, swipe, sposta), `ui.js`, `motori.js`
- `src/lib/pdf-strumenti.js`: operazioni PDF; `src/lib/immagini.js`: foglio, prospettiva, filtri
- `src/workers/`: motori fuori dal thread della pagina
- `src/prove/`: pagina di misura della M0, pubblicata in `/prove/`
- `src/web/sw.js`: uso senza rete. Se cambi una libreria in `vendor/`, alza il numero di `MOTORI`

## Licenza
AGPL-3.0-or-later, richiesta da MuPDF. Altri componenti: OpenCV, Tesseract e modelli PaddleOCR (Apache-2.0), ONNX Runtime, fflate, docx-to-pdf-wasm, scanic e il modello DocCornerNet per i bordi del foglio (MIT), carattere Onest (OFL).
