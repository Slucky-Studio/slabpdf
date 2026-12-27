// Testo pulito e Markdown. La struttura (paragrafi uniti, parole a capo ricucite, titoli, elenchi, tabelle,
// testa e piede a parte) è quella di «PDF in Word»: qui si rilegge il suo documento.
import { unzipSync, strFromU8 } from "fflate"; import { xml, cerca, f, val } from "./ooxml.js";
function riga(p, tab) {
  let s = ""; const giu = (n) => { for (const x of n.c) { if (x.n === "t") s += x.t || ""; else if (x.n === "tab" && n.n === "r") s += tab; else if (x.n === "br") s += "\n"; else if (x.n !== "pPr") giu(x); } }; giu(p); return s.trim();
}
/** Da .docx (fatto da noi) a { testo, md }. */
export function docxInTesto(by) {
  const corpo = cerca(xml(strFromU8(unzipSync(by)["word/document.xml"])), "body")[0], testo = [], md = [];
  let elenco = false;
  for (const b of corpo?.c || []) {
    if (b.n === "p") {
      const t = riga(b, "  "); if (!t) continue;
      const stile = val(b, "pPr", "pStyle") || "", punto = !!f(b, "pPr", "numPr"), liv = /^Titolo(\d)/.exec(stile)?.[1], v = punto ? "• " + t : t;
      // le voci di un elenco stanno attaccate, i paragrafi hanno una riga vuota in mezzo
      if (punto && elenco) { testo[testo.length - 1] += "\n" + v; md[md.length - 1] += "\n- " + t; }
      else { testo.push(v); md.push(liv && /^[\p{Lu}\d]/u.test(t) ? "#".repeat(+liv + 1) + " " + t.replace(/\n/g, " ") : punto ? "- " + t : t.replace(/^([#>+*-])/, "\\$1").replace(/\n/g, "  \n")); }
      elenco = punto;
    } else if (b.n === "tbl") {
      elenco = false;
      const righe = b.c.filter((x) => x.n === "tr").map((r) => r.c.filter((x) => x.n === "tc").flatMap((c) => {
        const unita = f(c, "tcPr", "vMerge") && val(c, "tcPr", "vMerge") !== "restart", t = unita ? "" : cerca(c, "p").map((p) => riga(p, " ")).filter(Boolean).join(" ").replace(/\n/g, " ");
        return [t, ...Array(Math.max(0, (+val(c, "tcPr", "gridSpan") || 1) - 1)).fill("")];
      }));
      const n = Math.max(0, ...righe.map((r) => r.length)); if (!n) continue;
      testo.push(righe.map((r) => r.join("\t")).join("\n"));
      const barre = (r) => "| " + Array.from({ length: n }, (_, i) => (r[i] || "").replace(/\|/g, "\\|")).join(" | ") + " |";
      md.push([barre(righe[0]), "|" + " --- |".repeat(n), ...righe.slice(1).map(barre)].join("\n"));
    }
  }
  return { testo: testo.join("\n\n"), md: md.join("\n\n") };
}
