"""Pagine di prova per l'OCR, tutte inventate: le disegna, le "fotografa" storte e in ombra, e salva il testo vero. Uso: python3 scripts/banco-campioni.py [cartella] [duro]"""
import json, sys, numpy as np, cv2
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
out = Path(sys.argv[1] if len(sys.argv) > 1 else ".cache/banco"); out.mkdir(parents=True, exist_ok=True)
DURO = "duro" in sys.argv[2:]  # mossa, più rumore, foglio incurvato
D = "/usr/share/fonts/truetype/"; W, H = 2480, 3508  # A4 a 300 dpi
F = {"sans": "LiberationSans-Regular", "serif": "LiberationSerif-Regular", "mono": "LiberationMono-Regular", "grasso": "LiberationSans-Bold"}
f = lambda n, pt: ImageFont.truetype(f"{D}liberation/{F[n]}.ttf", round(pt * 300 / 72))
IT = ("Gentile signora Però, le scriviamo perché la società che gestisce l'edificio ha già ricevuto più di una segnalazione. "
      "L'umidità nell'androne è aumentata: c'è una perdita vicino all'ascensore e l'acqua è arrivata fino al vano contatori. "
      "Lunedì 9 marzo 2026, dalle 8:30 alle 12:45, un tecnico verrà a verificare l'impianto; servirà l'accesso alla cantina n. 14. "
      "Se quel giorno non può essere presente, lasci le chiavi all'amministratore, cioè al dott. Attilio Fàbregas, entro venerdì. "
      "Il costo previsto è di € 1.235,80 (IVA al 22% inclusa) e sarà diviso così: metà ai proprietari, metà all'impresa. "
      "Qualunque novità verrà comunicata per iscritto. Dov'è necessario, sarà affisso un avviso al pian terreno. "
      "La ringraziamo per la disponibilità e restiamo a disposizione per ogni necessità: basterà telefonare allo 0000 123456.")
EN = ("Dear customer, thank you for choosing our service. Your appliance is covered by a two-year warranty starting from the date of purchase. "
      "Before the first use, remove all packaging and check that nothing is missing. Don't connect the unit if the cable looks damaged. "
      "The rated power is 1,450 W at 230 V; the noise level doesn't exceed 62 dB. Keep this booklet, because you'll need the serial number (SN 48-X7Q-0193) for any repair. "
      "Spare parts are available for at least ten years. If something goes wrong, write to help@example.invalid and we'll reply within 3 working days.")
def giustezza(d, t, fo, largo):
    r, c = [], ""
    for p in t.split():
        if d.textlength((c + " " + p).strip(), font=fo) > largo: r.append(c); c = p
        else: c = (c + " " + p).strip()
    return r + [c]
def foglio(w=W, h=H): i = Image.new("L", (w, h), 255); return i, ImageDraw.Draw(i)
def prosa(t, font, pt, x=260, y=300, largo=W - 520, im=None, inter=1.32):
    i, d = im or foglio(); fo = f(font, pt); v = []
    for r in giustezza(d, t, fo, largo): d.text((x, y), r, fill=28, font=fo); v.append(r); y += round(pt * 300 / 72 * inter)
    return i, v
def lettera(): return prosa(IT, "serif", 11.5)
def inglese(): return prosa(EN, "sans", 11)
def piccolo(): return prosa(IT + " " + IT, "sans", 7)
def colonne():
    im = foglio(); a = prosa(IT, "serif", 9, x=230, largo=930, im=im)[1]; b = prosa(EN, "serif", 9, x=1310, largo=930, im=im)[1]; return im[0], a + b
def tabella():
    i, d = foglio(); fo, fb = f("sans", 10), f("grasso", 10); v = []; y = 320; X = [240, 640, 1500, 1800, 2210]
    righe = [("Codice", "Descrizione", "Q.tà", "Prezzo", "Totale"), ("AB-1047", "Vite inox 4×40 mm", "250", "0,08", "20,00"), ("KL-0031/B", "Tassello da 8 mm", "100", "0,15", "15,00"), ("ZX-9920", "Pannello in lana di roccia", "12", "18,90", "226,80"), ("MM-5518", "Guaina adesiva 10 m", "3", "27,45", "82,35"), ("TT-0008", "Trasporto e facchinaggio", "1", "45,00", "45,00"), ("", "Imponibile", "", "", "389,15"), ("", "IVA 22%", "", "", "85,61"), ("", "Totale €", "", "", "474,76")]
    for n, r in enumerate(righe):
        for x, t in zip(X, r): d.text((x, y), t, fill=20, font=fb if n in (0, 8) else fo)
        d.line((220, y + 68, W - 180, y + 68), fill=120, width=3); v.append(" ".join(t for t in r if t)); y += 96
    return i, v
def scontrino():
    v = ["MINIMARKET LA PROVA", "Via Inventata 7 - Città Finta", "P.IVA 00000000000", "PANE CASERECCIO      2,35", "LATTE INTERO 1L      1,69", "CAFFÈ MACINATO 250G  4,20", "MELE KG 1,245        3,11", "SCONTO FEDELTÀ      -0,85", "TOTALE EURO         10,50", "CONTANTI            20,00", "RESTO                9,50", "18-11-2026 17:42  N. 0093", "ARRIVEDERCI E GRAZIE"]
    i, d = foglio(1180, 1500); fo = ImageFont.truetype(f"{D}liberation/{F['mono']}.ttf", 58)
    for n, r in enumerate(v): d.text((70, 90 + n * 100), r, fill=70, font=fo)
    return i, v
def codici():
    v = ["CITTÀ, QUALITÀ, PIÙ, PERCHÉ, È, LUNEDÌ, PERÒ", "Codice fiscale: XXXYYY00A00Z000X", "IBAN IT00 X000 0010 0200 0000 0123 456", "Pratica n. 2026/0O1l-8B5S", "Targa ZZ 000 ZZ", "Tel. +39 000 1234567", "Nato il 03/07/1901 a Città Inventata (XX)", "Temperatura 21,5 °C, superficie 84 m²", "Scadenza: 31.12.2027 ore 23:59", "https://esempio.invalid/area-clienti?id=77", "È già così: «virgolette», “doppie” e l'apostrofo"]
    i, d = foglio(); y = 320
    for n, r in enumerate(v): d.text((260, y), r, fill=25, font=f("sans" if n % 3 else "mono", 11)); y += 130
    return i, v
rng = np.random.default_rng(11)
def foto(page, seme):
    """Foto a mano: prospettiva, tavolo, luce calante, ombra del telefono, sfocatura e rumore."""
    p = cv2.cvtColor(np.array(page), cv2.COLOR_GRAY2BGR); h, w = p.shape[:2]; p = cv2.convertScaleAbs(cv2.multiply(p, (0.93, 0.965, 0.98, 0)))
    if DURO:
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); p = cv2.remap(p, xx, yy + 0.012 * h * np.sin(np.pi * xx / w) - 0.006 * h, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    FW, FH = 3024, 4032; al = 3150; la = al * w / h; k = min(1, 2300 / la); al *= k; la *= k; cx, cy = FW / 2, FH / 2
    q = np.float32([[-la / 2, -al / 2], [la / 2, -al / 2], [la / 2, al / 2], [-la / 2, al / 2]]); q *= 1 + rng.uniform(-0.035, 0.035, (4, 2)); t = np.deg2rad(rng.uniform(-4, 4)); q = q @ np.float32([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]]) + [cx, cy]
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), np.float32(q))
    x = np.linspace(0, 1, FW, dtype=np.float32)[None, :]; y = np.linspace(0, 1, FH, dtype=np.float32)[:, None]
    sf = np.full((FH, FW, 3), (62, 80, 106), np.uint8); f_ = cv2.warpPerspective(p, M, (FW, FH), dst=sf, flags=cv2.INTER_AREA, borderMode=cv2.BORDER_TRANSPARENT)
    luce = (1.02 - 0.4 * x * y - 0.12 * y) * (1 - 0.34 / (1 + np.exp(-((x * 0.62 + y * 0.5) - 0.8) * 26)))
    f_ = f_.astype(np.float32) * luce[..., None]; f_ = cv2.GaussianBlur(f_, (0, 0), 2.4 if DURO else 1.3) + rng.normal(0, 9 if DURO else 5, (FH, FW, 1)).astype(np.float32); return np.clip(f_, 0, 255).astype(np.uint8)
for i, (n, fa) in enumerate(dict(lettera=lettera, inglese=inglese, piccolo=piccolo, colonne=colonne, tabella=tabella, scontrino=scontrino, codici=codici).items()):
    im, v = fa(); (out / f"{n}.json").write_text(json.dumps(v, ensure_ascii=False)); cv2.imwrite(str(out / f"{n}.jpg"), foto(im, i), [cv2.IMWRITE_JPEG_QUALITY, 88]); print(n, len(" ".join(v)), "caratteri")
