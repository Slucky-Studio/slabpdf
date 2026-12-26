# Documenti Word ed Excel inventati per le prove: python3 scripts/campioni-office.py [cartella]
import sys, io, datetime
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH as AL, WD_BREAK, WD_TAB_ALIGNMENT as TB
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from PIL import Image, ImageDraw
out = sys.argv[1] if len(sys.argv) > 1 else "samples"
im = Image.new("RGB", (420, 160), "#eaf3ff"); g = ImageDraw.Draw(im); g.ellipse((20, 20, 140, 140), fill="#2f6fe0"); g.rectangle((170, 60, 390, 100), fill="#f28a3c"); b = io.BytesIO(); im.save(b, "PNG")
def campo(p, nome):
    for t, x in (("begin", None), (None, nome), ("end", None)):
        r = p.add_run()._r
        if t: e = OxmlElement("w:fldChar"); e.set(qn("w:fldCharType"), t)
        else: e = OxmlElement("w:instrText"); e.text = x
        r.append(e)
def sfondo(c, col): e = OxmlElement("w:shd"); e.set(qn("w:val"), "clear"); e.set(qn("w:fill"), col); c._tc.get_or_add_tcPr().append(e)
d = Document(); s = d.sections[0]; s.page_width, s.page_height = Cm(21), Cm(29.7); s.left_margin = s.right_margin = Cm(2.2); s.top_margin = s.bottom_margin = Cm(2.2)
d.styles["Normal"].font.name = "Calibri"; d.styles["Normal"].font.size = Pt(11)
h = s.header.paragraphs[0]; h.text = "Officina Esempio S.r.l.\tRelazione tecnica"; h.paragraph_format.tab_stops.add_tab_stop(Cm(16.6), TB.RIGHT)
f = s.footer.paragraphs[0]; f.alignment = AL.CENTER; f.add_run("Pagina "); campo(f, "PAGE"); f.add_run(" di "); campo(f, "NUMPAGES")
d.add_heading("Relazione sull'intervento di manutenzione", 0)
p = d.add_paragraph(); p.alignment = AL.JUSTIFY; p.add_run("L'impianto è stato verificato il ").bold = False; p.add_run("12 marzo 2026").bold = True; p.add_run(" presso la sede del cliente. Il controllo ha riguardato la caldaia, la pompa di circolazione e il quadro elettrico; "); r = p.add_run("nessuna anomalia grave"); r.italic = True; r.font.color.rgb = RGBColor(0xC0, 0x20, 0x20); p.add_run(" è stata riscontrata, però due componenti andranno sostituiti entro l'anno. Perché la garanzia resti valida, l'utilizzatore dovrà conservare questo documento insieme al libretto.")
d.add_heading("Materiali e costi", 1); d.add_paragraph("I prezzi sono in euro e comprendono l'IVA al 22%.")
righe = [("Descrizione", "Quantità", "Prezzo", "Totale"), ("Guarnizione in gomma per flangia da 1 pollice", "4", "2,50", "10,00"), ("Valvola di sicurezza 3 bar", "1", "38,90", "38,90"), ("Manodopera specializzata", "3", "42,00", "126,00"), ("Totale", "", "", "174,90")]
t = d.add_table(len(righe), 4); t.style = "Table Grid"; larg = [Cm(8.2), Cm(2.4), Cm(3), Cm(3)]
for i, r in enumerate(righe):
    for j, x in enumerate(r):
        c = t.cell(i, j); c.width = larg[j]; q = c.paragraphs[0]; z = q.add_run(x); z.bold = i in (0, 4); q.alignment = AL.RIGHT if j else AL.LEFT
        if i == 0: sfondo(c, "D9E7FB")
u = t.cell(4, 0).merge(t.cell(4, 2))
d.add_heading("Cose da fare", 2)
for x in ("Ordinare la guarnizione di ricambio.", "Avvisare l'amministratore almeno 5 giorni prima dell'intervento, indicando l'orario previsto e la durata dell'interruzione del servizio di riscaldamento.", "Aggiornare il registro."): d.add_paragraph(x, style="List Bullet")
d.add_paragraph("Poi, nell'ordine:")
for x in ("Chiudere l'acqua.", "Svuotare l'impianto.", "Rimontare e provare."): d.add_paragraph(x, style="List Number")
d.add_picture(b, width=Cm(7)); d.paragraphs[-1].alignment = AL.CENTER
d.add_page_break(); d.add_heading("Condizioni generali", 1)
for i in range(1, 15):
    p = d.add_paragraph(); p.alignment = AL.JUSTIFY; p.paragraph_format.space_after = Pt(6); p.add_run(f"Art. {i}. ").bold = True; p.add_run("Il committente s'impegna a consentire l'accesso ai locali nei giorni concordati e a segnalare per iscritto eventuali difetti entro otto giorni dalla consegna. L'esecutore risponde dei lavori eseguiti a regola d'arte, salvo l'usura normale dei materiali e l'uso improprio.")
p = d.add_paragraph(); p.paragraph_format.tab_stops.add_tab_stop(Cm(10)); p.paragraph_format.space_before = Pt(24); p.add_run("Data ____________\tFirma ____________________")
d.save(f"{out}/relazione.docx")
w = Workbook(); a = w.active; a.title = "Spese"; fine = Side(style="thin", color="999999"); bordo = Border(left=fine, right=fine, top=fine, bottom=fine)
a["A1"] = "Spese di casa 2026"; a["A1"].font = Font(size=16, bold=True, color="1F4E9E"); a.merge_cells("A1:F1"); a["A1"].alignment = Alignment(horizontal="center")
for j, x in enumerate(("Data", "Voce", "Categoria", "Quantità", "Prezzo", "Totale"), 1): c = a.cell(3, j, x); c.font = Font(bold=True, color="FFFFFF"); c.fill = PatternFill("solid", fgColor="2F6FE0"); c.border = bordo
voci = [("Bolletta luce", "Utenze", 1, 84.35), ("Vernice bianca lavabile per interni da 10 litri", "Casa", 2, 38.9), ("Viti", "Casa", 250, .04), ("Abbonamento palestra", "Tempo libero", 1, -35), ("Spesa", "Alimentari", 3, 1250.5)]
for i in range(60):
    v = voci[i % 5]; r = 4 + i
    for j, x in enumerate((datetime.date(2026, 1, 1) + datetime.timedelta(days=i * 3), *v, f"=D{r}*E{r}"), 1): c = a.cell(r, j, x); c.border = bordo; c.number_format = {1: "DD/MM/YYYY", 5: '#,##0.00 "€"', 6: '#,##0.00 "€";[Red]-#,##0.00 "€"'}.get(j, "General")
a["E64"] = "Totale"; a["F64"] = "=SUM(F4:F63)"; a["F64"].number_format = '#,##0.00 "€"'; a["F64"].font = a["E64"].font = Font(bold=True)
for k, v in zip("ABCDEF", (12, 34, 14, 10, 12, 14)): a.column_dimensions[k].width = v
z = w.create_sheet("Largo"); z.append(["Mese"] + [f"Giorno {i}" for i in range(1, 25)])
for m in ("Gennaio", "Febbraio", "Marzo"): z.append([m] + [round(i * 1.37, 2) for i in range(1, 25)])
z["A6"] = "Percentuale"; z["B6"] = .256; z["B6"].number_format = "0.0%"; z["A7"] = "Ora"; z["B7"] = datetime.time(14, 30); z["B7"].number_format = "hh:mm"; z["A8"] = "Codice"; z["B8"] = "00123"; z["A9"] = "Vero"; z["B9"] = True
w.create_sheet("Vuoto"); w.create_sheet("Nascosto").sheet_state = "hidden"; w["Nascosto"]["A1"] = "non si deve vedere"; w.save(f"{out}/spese.xlsx")
