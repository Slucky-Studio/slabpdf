# SlabPDF

PWA privata per iPhone: scanner di documenti e strumenti PDF, tutto elaborato sul telefono.

**Stato: M6** (annotazioni e oscuramento; da provare su iPhone). Funzionano: scanner (ricerca del foglio, scatto automatico, bordi a mano, sei filtri, Spiana, gomma, pulizia, firme), archivio e cartelle, lettore, 20 strumenti PDF, copia di sicurezza, uso senza rete, lettura del testo (OCR), annotazioni, oscuramento, documenti lunghi (modo «Lungo»: una foto, più scatti o scorrimento continuo, unione e ritaglio automatici; lo scorrimento è ancora da provare su iPhone). Nell'app compaiono solo gli strumenti che funzionano.

**Mancano:** Word ed Excel (M7), firma digitale e confronto (M8).

## Lettura del testo
- Parte da sola dopo il salvataggio (si spegne dalle Impostazioni), una pagina per volta; si ferma durante la scansione e riprende se l'app viene chiusa.
- Il testo va nel PDF come livello invisibile: si cerca e si seleziona anche in altre app. Le pagine che hanno già il loro testo non si toccano. I PDF firmati digitalmente o con limiti di modifica non si riscrivono: il testo resta solo nell'app. Quelli con password non si leggono.
- **Veloce:** PaddleOCR tiny, sulla foto senza filtro quando c'è. **Precisa:** PaddleOCR tiny e Tesseract italiano insieme, uniti per posizione (`src/lib/lettura.js`).

Banco di prova: 7 pagine inventate, "fotografate" storte e in ombra, in Chromium su computer. Errori sui caratteri e parole esatte:

| Lettura | Senza filtro | Per la stampa |
|---|---|---|
| Veloce | 0,9%, 95% | 2,2%, 90% |
| Solo Tesseract | 1,0%, 98% | 0,6%, 98% |
| Precisa | 0,3%, 99% | 0,2%, 99% |

PaddleOCR small è stato scartato: con le foto difficili fa più errori del tiny ed è circa tre volte più lento. **Limiti:** foto mosse, righe curve e caratteri sotto gli 8 punti peggiorano molto (usare Spiana); pagine girate di lato e scrittura a mano non sono gestite.

- Nel repository c'è solo codice. I campioni in `samples/` sono inventati: **mai documenti veri**, il repository è pubblico.
- Nessuna richiesta verso altri siti: la impone una Content-Security-Policy.

## Annotazioni
- Vere annotazioni PDF (evidenzia, sottolinea, barra, disegno, testo, nota): si vedono nelle altre app e si possono modificare o cancellare in seguito. Unisci, Dividi ed Estrai le portano con sé.
- Evidenzia, sottolinea e barra si agganciano alle parole (servono il testo del PDF o quello letto).
- Le note si leggono e si cambiano solo nella schermata Annota, non toccandole nel lettore. I PDF firmati o con limiti di modifica si salvano come copia «(annotato)».

## Oscuramento
- Crea sempre una copia «(oscurato)»: l'originale resta com'è.
- Le pagine toccate diventano immagini con il nero nei pixel (220 dpi, al massimo 12 MP); il testo cercabile si rilegge dall'immagine. Il file è nuovo: gli oggetti non usati si eliminano.
- Nella copia si perdono titolo, autore, segnalibri, allegati e link; sulle pagine oscurate le annotazioni diventano fisse e le note adesive si tolgono.
- «Parola» e «Dati tipici» vedono solo il testo: non scrittura a mano, loghi, codici a barre, e sbagliano dove sbaglia la lettura. **Controllare sempre le pagine a occhio.**
- Sulle pagine non toccate resta anche ciò che è fuori dal ritaglio, e «Rileggi preciso» non le rilegge.

## Comandi
`npm ci`, `npm test`, `npm run build`, `npm run serve` (http://localhost:8123/slabpdf/). Ogni push su `main` prova, pubblica su GitHub Pages e collauda il sito vero con WebKit e Chromium (`scripts/collaudo.mjs`).

Banco OCR: `python3 scripts/banco-campioni.py`, poi `node scripts/banco-ocr.mjs <chromium>` con il server acceso (`FILTRO=orig`, `CAMPIONI=.cache/duro/`).

## Dove sta cosa
- `src/app/`: app. `archivio.js` (IndexedDB), `scanner.js`, `strumenti.js` (catalogo), `gesti.js` (pressione, swipe, sposta), `ui.js`, `motori.js`
- `src/app/ocr.js`: coda di lettura e ricerca; `src/lib/lettura.js`: ordine di lettura e fusione
- `src/lib/pdf-strumenti.js`: operazioni PDF e testo invisibile; `src/lib/pdf-segni.js`: annotazioni, ricerca dei dati e oscuramento (schermata in `src/app/segna.js`); `src/lib/immagini.js`: foglio, prospettiva, filtri
- `src/workers/`: motori fuori dal thread della pagina
- `src/prove/`: pagina di misura della M0, pubblicata in `/prove/`
- `src/web/sw.js`: uso senza rete. Se cambi una libreria in `vendor/`, alza il numero di `MOTORI`

## Licenza
AGPL-3.0-or-later, richiesta da MuPDF. Altri componenti: OpenCV, Tesseract e modelli PaddleOCR (Apache-2.0), ONNX Runtime, fflate, docx-to-pdf-wasm, scanic e il modello DocCornerNet per i bordi del foglio (MIT), carattere Onest (OFL).
