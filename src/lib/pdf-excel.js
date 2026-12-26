// PDF in Excel: una tabella, un foglio. Numeri, importi e date diventano valori veri.
import { zipSync, strToU8 } from "fflate"; import { leggiPagina, tabelle, lineeDaPixel } from "./struttura.js"; import { valore } from "./numeri.js";
export const esc = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TESTA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
/** Pagina letta, con le linee cercate nell'immagine se è una scansione. */
export function pagina(mupdf, d, i) {
  const p = d.loadPage(i), P = leggiPagina(mupdf, p); if (P.scansione && P.copre) { const k = 150 / 72, x = p.toPixmap(mupdf.Matrix.scale(k, k), mupdf.ColorSpace.DeviceGray, false, false), l = lineeDaPixel(x.getPixels(), x.getWidth(), x.getHeight(), x.getStride(), 1 / k); P.o.push(...l.o); P.v.push(...l.v); x.destroy(); } p.destroy(); return P;
}
const firma = (t, r) => t.celle.filter((c) => c.r === r).map((c) => c.t).join("|");
export function pdfInExcel(mupdf, d, avanza) {
  const T = []; let storte = 0;
  for (let i = 0; i < d.countPages(); i++) {
    avanza?.(i, d.countPages()); const P = pagina(mupdf, d, i); storte += P.storte;
    tabelle(P, true).forEach((t, j) => {
      const u = T.at(-1), nc = t.x.length - 1;
      // la stessa tabella che continua nella pagina dopo resta in un foglio solo
      if (!j && u && u.pag === i - 1 && u.ultima && u.nc === nc && t.x.every((x, k) => Math.abs(x - u.x[k]) < P.W * 0.025) && !!t.bordi === !!u.bordi) { const giu = firma(t, 0) === u.testa ? 1 : 0, da = u.nr - giu; for (const c of t.celle) if (c.r >= giu) u.celle.push({ ...c, r: c.r + da }); u.nr += t.y.length - 1 - giu; u.pag = i; return; }
      T.push({ x: t.x, celle: t.celle.map((c) => ({ ...c })), bordi: t.bordi, nc, nr: t.y.length - 1, testa: firma(t, 0), pag: i, da: i, n: j });
    }); T.forEach((t) => (t.ultima = 0)); if (T.length && T.at(-1).pag === i) T.at(-1).ultima = 1;
  }
  if (!T.length) throw new Error("Non ho trovato tabelle in questo documento");
  return { by: scrivi(T), fogli: T.length, avvisi: storte > 20 ? ["Il testo scritto in verticale non è stato letto"] : [] };
}
const lettera = (c) => { let s = ""; for (c++; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s; return s; };
function scrivi(T) {
  const stili = [""], fmt = [], font = ['<font><sz val="11"/><name val="Calibri"/></font>', '<font><b/><sz val="11"/><name val="Calibri"/></font>', '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'], fondi = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const idx = (l, x) => { let i = l.indexOf(x); if (i < 0) i = l.push(x) - 1; return i; }, chiaro = (h) => [0, 2, 4].reduce((s, i) => s + parseInt(h.slice(i, i + 2), 16), 0) > 330;
  const xf = (c, f, bordo) => { const nf = !f || f === "General" ? 0 : 164 + idx(fmt, f), fi = c.sfondo ? idx(fondi, `<fill><patternFill patternType="solid"><fgColor rgb="FF${c.sfondo}"/></patternFill></fill>`) : 0, fo = c.sfondo && !chiaro(c.sfondo) ? 2 : c.b ? 1 : 0, al = c.al === "center" || c.al === "right" ? ` horizontal="${c.al}"` : ""; return idx(stili, `<xf numFmtId="${nf}" fontId="${fo}" fillId="${fi}" borderId="${bordo ? 1 : 0}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${al} vertical="center" wrapText="1"/></xf>`); };
  const usati = new Set(), nomi = [], file = {};
  T.forEach((t, k) => {
    let n = T.length === 1 ? "Tabella" : `Tabella ${k + 1}`; usati.add(n); nomi.push(n); const uniti = [], righe = Array.from({ length: t.nr }, () => []); const lun = Array(t.nc).fill(6);
    for (const c of t.celle) { const v = c.t && valore(c.t), s = xf(v && c.al === "left" ? { ...c, al: "" } : c, v?.fmt, !!t.bordi), rf = lettera(c.c) + (c.r + 1); if (c.n === 1 && c.t) lun[c.c] = Math.max(lun[c.c], Math.min(48, c.t.length * 1.08 + 2.5)); righe[c.r][c.c] = !c.t ? `<c r="${rf}" s="${s}"/>` : v ? `<c r="${rf}" s="${s}"><v>${v.v}</v></c>` : `<c r="${rf}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(c.t)}</t></is></c>`;
      if (c.n > 1 || c.m > 1) { uniti.push(`${rf}:${lettera(c.c + c.n - 1)}${c.r + c.m}`); for (let r = c.r; r < c.r + c.m; r++) for (let q = c.c; q < c.c + c.n; q++) if (r !== c.r || q !== c.c) righe[r] && (righe[r][q] = `<c r="${lettera(q)}${r + 1}" s="${s}"/>`); } }
    const altezza = (r) => { const m = Math.max(1, ...t.celle.filter((c) => c.r === r && c.n === 1 && c.m === 1).map((c) => Math.ceil((c.t.length * 1.08) / lun[c.c]))); return m > 1 ? ` ht="${m * 15}" customHeight="1"` : ""; };
    file[`xl/worksheets/sheet${k + 1}.xml`] = `${TESTA}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetFormatPr defaultRowHeight="15"/><cols>${lun.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w.toFixed(1)}" customWidth="1"/>`).join("")}</cols><sheetData>${righe.map((r, i) => `<row r="${i + 1}"${altezza(i)}>${r.join("")}</row>`).join("")}</sheetData>${uniti.length ? `<mergeCells count="${uniti.length}">${uniti.map((u) => `<mergeCell ref="${u}"/>`).join("")}</mergeCells>` : ""}<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${t.nc > 7 ? "landscape" : "portrait"}" fitToHeight="0"/></worksheet>`;
  });
  stili[0] = '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'; const lato = (n) => `<${n} style="thin"><color rgb="FF999999"/></${n}>`, tipi = "application/vnd.openxmlformats-officedocument.spreadsheetml.", R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  file["xl/styles.xml"] = `${TESTA}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${fmt.length ? `<numFmts count="${fmt.length}">${fmt.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join("")}</numFmts>` : ""}<fonts count="${font.length}">${font.join("")}</fonts><fills count="${fondi.length}">${fondi.join("")}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${["left", "right", "top", "bottom"].map(lato).join("")}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${stili.length}">${stili.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  file["xl/workbook.xml"] = `${TESTA}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${nomi.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`;
  file["xl/_rels/workbook.xml.rels"] = `${TESTA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${nomi.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${nomi.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`;
  file["_rels/.rels"] = `${TESTA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  file["[Content_Types].xml"] = `${TESTA}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tipi}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipi}styles+xml"/>${nomi.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tipi}worksheet+xml"/>`).join("")}</Types>`;
  const ordine = ["[Content_Types].xml", "_rels/.rels"]; return zipSync(Object.fromEntries([...ordine, ...Object.keys(file).filter((x) => !ordine.includes(x))].map((n) => [n, strToU8(file[n])])), { level: 6 });
}
