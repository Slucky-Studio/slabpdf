"""Genera i campioni sintetici della M0 (tutti i dati sono inventati)."""
import json, sys, numpy as np, cv2
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
out = Path(__file__).resolve().parent.parent / "samples"; out.mkdir(exist_ok=True)
D = "/usr/share/fonts/truetype/"
def font(bold=False, size=30, serif=False):
    fam = "Serif" if serif else "Sans"
    for p in (f"{D}liberation/Liberation{fam}-{'Bold' if bold else 'Regular'}.ttf", f"{D}dejavu/DejaVu{'Serif' if serif else 'Sans'}{'-Bold' if bold else ''}.ttf"):
        if Path(p).exists(): return ImageFont.truetype(p, size)
    raise SystemExit("font mancanti")
W, H = 1654, 2339  # A4 a 200 dpi
righe = [  # (testo, dimensione, grassetto, con grazie)
 ("ACQUEDOTTO DI PROVA S.p.A.", 44, 1, 0), ("Via dei Campioni 12 - 00000 Città Inventata (XX)", 24, 0, 0), ("", 20, 0, 0),
 ("Bolletta n. 2026/004871 del 14/11/2026", 32, 1, 0), ("Codice cliente: 7730-AB-15592", 28, 0, 0), ("Scadenza pagamento: 05/12/2026", 28, 0, 0),
 ("Totale da pagare: € 128,47", 34, 1, 0), ("", 20, 0, 0),
 ("Gentile cliente, la informiamo che il consumo del periodo è", 28, 0, 1), ("aumentato del 12% rispetto allo stesso trimestre dell'anno", 28, 0, 1),
 ("precedente. Perciò le consigliamo di verificare che non ci siano", 28, 0, 1), ("perdite nell'impianto: più della metà dei casi è dovuta a un", 28, 0, 1),
 ("rubinetto che gocciola o a uno sciacquone difettoso.", 28, 0, 1), ("", 20, 0, 0),
 ("Lettura precedente: 1.284 m³    Lettura attuale: 1.347 m³", 26, 0, 0), ("Quota fissa: € 18,30    Quota variabile: € 98,49    IVA: € 11,68", 26, 0, 0), ("", 20, 0, 0),
 ("Può pagare con bonifico sull'IBAN IT00X0000000000000000123456", 26, 0, 0), ("indicando la causale \"Bolletta 2026/004871\".", 26, 0, 0), ("", 20, 0, 0),
 ("In caso di ritardo saranno applicati gli interessi di mora previsti dal", 20, 0, 0), ("regolamento. Per reclami scriva a reclami@esempio.invalid oppure chiami", 20, 0, 0),
 ("il numero 800 000 000, dal lunedì al venerdì, dalle 8:30 alle 17:00.", 20, 0, 0), ("", 20, 0, 0),
 ("Società soggetta a direzione e coordinamento di Gruppo Prova S.r.l.", 17, 0, 0), ("Capitale sociale € 1.000.000,00 i.v. - Partita IVA 00000000000", 17, 0, 0)]
im = Image.new("L", (W, H), 255); d = ImageDraw.Draw(im); y = 170
for t, s, b, g in righe:
    d.text((150, y), t, fill=25, font=font(b, s, g)); y += int(s * 2.75)
im.save(out / "pulita.png")
(out / "testo.json").write_text(json.dumps([r[0] for r in righe if r[0]], ensure_ascii=False, indent=1))
rng = np.random.default_rng(7)
def foto(page, curva=False):
    p = cv2.cvtColor(np.array(page), cv2.COLOR_GRAY2BGR); h, w = p.shape[:2]
    p = (p.astype(np.float32) * [0.93, 0.965, 0.98]).astype(np.uint8)   # carta calda
    FW, FH = 3024, 4032
    y, x = np.mgrid[0:FH, 0:FW].astype(np.float32)
    bg = np.stack([60 + 14*np.sin(x/90 + np.sin(y/260)*2), 78 + 16*np.sin(x/90 + np.sin(y/260)*2), 104 + 18*np.sin(x/90 + np.sin(y/260)*2)], 2)
    dst = np.float32([[470, 420], [2640, 560], [2560, 3620], [330, 3480]])
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), dst)
    if curva:  # pagina incurvata come vicino alla rilegatura
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        p = cv2.remap(p, xx, yy + 140*np.sin(np.pi*xx/w) - 70, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    f = cv2.warpPerspective(p, M, (FW, FH), flags=cv2.INTER_CUBIC); m = cv2.warpPerspective(np.full((h, w), 255, np.uint8), M, (FW, FH))
    a = (m.astype(np.float32)/255)[..., None]; f = f*a + bg*(1-a)
    luce = 1.02 - 0.42*(x/FW)*(y/FH) - 0.16*(y/FH)                       # luce calante
    ombra = 1 - 0.38*np.clip(1/(1+np.exp(-((x*0.55 + y*0.35) - 2500)/110)), 0, 1)  # ombra del telefono
    f = f*(luce*ombra)[..., None]
    f = cv2.GaussianBlur(f, (0, 0), 1.5); f += rng.normal(0, 5.5, f.shape[:2])[..., None] + rng.normal(0, 2.5, f.shape)
    return np.clip(f, 0, 255).astype(np.uint8)
cv2.imwrite(str(out/"foto.jpg"), foto(im), [cv2.IMWRITE_JPEG_QUALITY, 86])
cv2.imwrite(str(out/"foto-curva.jpg"), foto(im, True), [cv2.IMWRITE_JPEG_QUALITY, 86])
# Word di prova
from docx import Document
from docx.shared import Pt, RGBColor
doc = Document(); doc.styles["Normal"].font.name = "Calibri"; doc.styles["Normal"].font.size = Pt(11)
doc.add_heading("Preventivo di prova n. 42", 0)
doc.add_paragraph("Città Inventata, 24 dicembre 2026")
p = doc.add_paragraph("Con la presente le inviamo il preventivo per la "); p.add_run("sostituzione della caldaia").bold = True; p.add_run(", comprensivo di manodopera e "); r = p.add_run("smaltimento"); r.italic = True; r.font.color.rgb = RGBColor(0xB0,0x30,0x30); p.add_run(". È valido 30 giorni.")
t = doc.add_table(rows=1, cols=4); t.style = "Light Grid Accent 1"
for c, s in zip(t.rows[0].cells, ["Voce", "Quantità", "Prezzo", "Totale"]): c.text = s
for r_ in [("Caldaia a condensazione", "1", "€ 1.450,00", "€ 1.450,00"), ("Manodopera (ore)", "8", "€ 38,00", "€ 304,00"), ("Smaltimento", "1", "€ 60,00", "€ 60,00")]:
    for c, s in zip(t.add_row().cells, r_): c.text = s
doc.add_heading("Condizioni", 1)
for s in ["Acconto del 30% alla conferma.", "Saldo a fine lavori.", "Garanzia di 24 mesi."]: doc.add_paragraph(s, style="List Bullet")
doc.add_page_break(); doc.add_heading("Seconda pagina", 1)
for _ in range(6): doc.add_paragraph("Questo paragrafo serve a riempire la pagina e a controllare che gli a capo, i margini e i caratteri accentati (à è é ì ò ù €) restino al loro posto dopo la conversione.")
doc.save(out/"preventivo.docx")
