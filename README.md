# SlabPDF

PWA privata per iPhone: scanner di documenti, OCR e strumenti PDF, tutto elaborato sul telefono.

**Stato: M0, prove di fattibilità.** La pagina pubblicata misura cosa regge l'iPhone (fotocamera, filtri, OCR, PDF, Office, memoria, uso senza rete). Non è ancora l'app.

- Nel repository c'è solo codice. I campioni in `samples/` sono inventati: **mai documenti veri**, il repository è pubblico.
- Nessuna richiesta verso altri siti: la impone una Content-Security-Policy messa dal service worker.

## Comandi
`npm ci`, `npm test`, `npm run build`, `npm run serve` (http://localhost:8123/slabpdf/). Ogni push su `main` prova e pubblica su GitHub Pages.

## Dove sta cosa
- `src/lib/immagini.js`: bordi del foglio, prospettiva, bianco e nero ad alto contrasto
- `src/workers/`: immagini (OpenCV), PDF (MuPDF), OCR (PaddleOCR), Office leggero
- `src/web/`: pagina di prova, LibreOffice, service worker
- `scripts/modelli.json`: modelli OCR scaricati durante la build, con impronta verificata

## Licenza
AGPL-3.0-or-later, richiesta da MuPDF. Altri componenti: OpenCV, Tesseract e modelli PaddleOCR (Apache-2.0), ONNX Runtime (MIT), LibreOffice WASM (MPL-2.0), docx-to-pdf-wasm (MIT).
