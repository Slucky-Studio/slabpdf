# OmniPDF

Prima si chiamava SlabPDF: indirizzo, repository e archivio sul telefono (`slabpdf`) restano quelli, così i documenti non si perdono.

PWA privata per iPhone: scanner di documenti e strumenti PDF, tutto elaborato sul telefono.

**Stato: M8** (firma digitale e confronto; M6, M7 e M8 da provare su iPhone). Funzionano: scanner (ricerca del foglio, scatto automatico, bordi a mano, sei filtri, Spiana, gomma, pulizia, firme), archivio e cartelle, lettore, 28 strumenti PDF, conversioni Word ed Excel nei due versi, firma digitale, confronto, copia di sicurezza, uso senza rete, lettura del testo (OCR), annotazioni, oscuramento, documenti lunghi (modo «Lungo»: una foto, più scatti o scorrimento continuo, unione e ritaglio automatici; lo scorrimento è ancora da provare su iPhone). Nell'app compaiono solo gli strumenti che funzionano.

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

## Scatto
- Due motori immagini: uno segue l'anteprima, l'altro prepara le pagine. La miniatura ritagliata e filtrata viene da una copia piccola, la pagina vera arriva dopo.
- Lo scatto automatico riconosce il foglio nuovo da quello che c'è scritto (`impronta` e `ricorda` in `src/lib/foglio.js`), non dalla posizione. Prova: `FOGLI=50 node scripts/scatti.mjs`. **Limite:** due pagine quasi identiche, scambiate senza che il foglio esca dall'inquadratura, possono sembrare la stessa: si scatta a mano.
- Bozza: ogni immagine si scrive una volta sola (`z:` nell'archivio `vari`).

## Annotazioni
- Il testo si scrive sulla pagina: 8 caratteri, corpo da 4 a 200, grassetto, corsivo, sottolineato, allineamento, qualunque colore. Il carattere entra nel PDF (solo le lettere usate). Testi e note si spostano trascinandoli; gli altri segni si scelgono con un tocco (col tocco lungo in Disegna e Pennarello).
- Vere annotazioni PDF (evidenzia, sottolinea, barra, disegno, testo, nota): si vedono nelle altre app e si possono modificare o cancellare in seguito. Unisci, Dividi ed Estrai le portano con sé.
- Evidenzia, sottolinea e barra si agganciano alle parole (servono il testo del PDF o quello letto).
- Le note si leggono e si cambiano solo nella schermata Annota, non toccandole nel lettore. I PDF firmati o con limiti di modifica si salvano come copia «(annotato)».

## Oscuramento
- Crea sempre una copia «(oscurato)»: l'originale resta com'è.
- Le pagine toccate diventano immagini con il nero nei pixel (220 dpi, al massimo 12 MP); il testo cercabile si rilegge dall'immagine. Il file è nuovo: gli oggetti non usati si eliminano.
- Nella copia si perdono titolo, autore, segnalibri, allegati e link; sulle pagine oscurate le annotazioni diventano fisse e le note adesive si tolgono.
- «Parola» e «Dati sensibili» vedono solo il testo: non scrittura a mano, loghi, codici a barre, e sbagliano dove sbaglia la lettura. **Controllare sempre le pagine a occhio.**
- Sulle pagine non toccate resta anche ciò che è fuori dal ritaglio, e «Rileggi preciso» non le rilegge.

## Firma digitale
- PAdES-B (`ETSI.CAdES.detached`, SHA-256, RSA), aggiunta in coda al file: l'originale e le firme di prima restano identici. L'app salva una copia «(firmato digitalmente)».
- Certificato creato nell'app (RSA 2048, autofirmato, 5 anni) o da file .p12/.pfx. Resta nel telefono chiuso con la sua password, che si chiede a ogni firma; entra anche nella copia di sicurezza.
- **Valore:** con il certificato creato qui non è una firma qualificata e non vale come una firma a mano; chi la apre vede «emittente sconosciuto».
- **Limiti:** niente marca temporale (l'ora è quella del telefono) né controllo di revoca; solo RSA; niente smart card, CIE o firma remota; PDF con password da sbloccare prima; l'app non verifica le firme altrui. Verificata con OpenSSL e Poppler, non ancora con Adobe Reader.

## Confronto
- Testo parola per parola su tutto il documento, pagine abbinate anche se ne è stata inserita o tolta una; in più le zone che si vedono diverse (in grigio: un cambio di solo colore può sfuggire).
- Le scansioni si leggono prima. Con il testo le pagine si riallineano (scala e spostamento); senza testo si corregge solo un piccolo spostamento.
- **Limiti:** foto storte o ruotate danno falsi allarmi; pagine riordinate risultano tolte e aggiunte; gli errori di lettura compaiono come differenze.

## Word ed Excel
Tutto scritto qui, sopra MuPDF: il motore leggero provato nella M0 perdeva bordi, elenchi, numeri di pagina e salti pagina. Caratteri compresi: Carlito (misure di Calibri), Caladea (Cambria) e quelli di MuPDF per Arial, Times e Courier; gli altri vengono sostituiti.
- **PDF in Word:** testo che scorre, da modificare: paragrafi ricomposti, titoli, elenchi, tabelle, immagini, testa e piè di pagina. Limiti: il testo su più colonne torna su una; i disegni e i grafici diventano immagini; il testo verticale si perde; collegamenti, note e moduli non passano; l'impaginazione può spostarsi.
- **PDF in Excel:** un foglio per tabella, con o senza linee; le tabelle che continuano nella pagina dopo si uniscono. Importi, percentuali e date diventano valori; codici con zeri iniziali e telefoni restano testo. Le tabelle senza linee si riconoscono dagli allineamenti: possono sfuggire o avere colonne sbagliate.
- **Scansioni:** se manca il testo si legge prima (OCR veloce). Le linee delle tabelle si cercano nell'immagine. Una scansione firmata o con limiti va prima copiata con Estrai pagine.
- **Word in PDF:** solo .docx. Limiti: niente grafici, forme e immagini EMF/WMF; le note a piè di pagina vanno alla fine; il testo non gira attorno alle immagini; le revisioni risultano accettate.
- **Excel in PDF:** solo .xlsx; ogni foglio visibile su A4, colonne adattate alla larghezza, in orizzontale se serve. Limiti: niente grafici e formattazione condizionale; le formule senza risultato salvato restano vuote, con un avviso; l'area di stampa del file non conta.

## Comandi
`npm ci`, `npm test`, `npm run build`, `npm run serve` (http://localhost:8123/slabpdf/). Ogni push su `main` prova, pubblica su GitHub Pages e collauda il sito vero con WebKit e Chromium (`scripts/collaudo.mjs`).

Banco OCR: `python3 scripts/banco-campioni.py`, poi `node scripts/banco-ocr.mjs <chromium>` con il server acceso (`FILTRO=orig`, `CAMPIONI=.cache/duro/`).

## Dove sta cosa
- `src/app/`: app. `archivio.js` (IndexedDB), `scanner.js`, `strumenti.js` (catalogo), `gesti.js` (pressione, swipe, sposta), `ui.js`, `motori.js`
- `src/app/ocr.js`: coda di lettura e ricerca; `src/lib/lettura.js`: ordine di lettura e fusione
- `src/lib/pdf-strumenti.js`: operazioni PDF e testo invisibile; `src/lib/pdf-segni.js`: annotazioni, ricerca dei dati e oscuramento (schermata in `src/app/segna.js`); `src/lib/immagini.js`: foglio, prospettiva, filtri
- `src/lib/firma.js`: certificati e firma digitale (schermata in `src/app/firma-digitale.js`); `src/lib/differenze.js`: confronto (schermata in `src/app/confronta.js`)
- `src/lib/struttura.js`: parole, linee e tabelle di una pagina PDF; `pdf-word.js` e `pdf-excel.js` scrivono i file di Office; `word-pdf.js` ed `excel-pdf.js` li leggono; `impagina.js` e `penna.js` dispongono e disegnano; `ooxml.js` e `numeri.js` sono comuni. Campioni: `python3 scripts/campioni-office.py` (Excel va poi aperto e salvato, per avere i risultati delle formule)
- `src/workers/`: motori fuori dal thread della pagina
- `src/prove/`: pagina di misura della M0, pubblicata in `/prove/`
- `src/web/sw.js`: uso senza rete. Se cambi una libreria in `vendor/`, alza il numero di `MOTORI`

## Licenza
AGPL-3.0-or-later, richiesta da MuPDF. Altri componenti: node-forge (BSD), jsdiff (BSD), OpenCV, Tesseract e modelli PaddleOCR (Apache-2.0), ONNX Runtime, fflate, scanic e il modello DocCornerNet per i bordi del foglio (MIT), caratteri Onest, Montserrat, Lora, Caveat, Carlito, Caladea, Inter, Nunito, Jost, Cabin, Open Sans, Gelasio, Libre Baskerville, EB Garamond, Playfair Display, Dancing Script, Great Vibes, Kalam, Patrick Hand, Anton, Oswald e Cinzel (OFL), Special Elite e Permanent Marker (Apache-2.0).

## Più file insieme
«Più file» negli strumenti lavora su più documenti, uno alla volta (`inSerie` in `strumenti.js`, `oscuraTanti` in `segna.js`); chi non riesce si salta e si dice alla fine. Restano a un file solo gli strumenti in `UNO_SOLO`. Prova: `node scripts/tanti.mjs chromium URL [chrome]`.
