import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import * as mupdf from "mupdf";
import { nuovoInPdf, inMarkdown } from "../src/lib/nuovo.js";
const z = (s, x = {}) => ({ s, f: "Arial", c: 12, b: false, i: false, u: false, col: "000000", ...x });
const righe = [{ k: "h1", r: [z("Spesa di casa", { c: 20, b: true })] }, { k: "p", r: [z("Una frase con "), z("grassetto ", { b: true }), z("e perché no, 12 €.")] }, { k: "p", r: [z("")] }, { k: "ul", r: [z("latte")] }, { k: "ul", r: [z("pane")] }, { k: "ol", r: [z("primo")] }, { k: "ol", r: [z("secondo")] }];
test("Documento nuovo: Markdown con titolo, grassetto ed elenchi", () => {
  assert.equal(inMarkdown(righe), "# Spesa di casa\n\nUna frase con **grassetto** e perché no, 12 €.\n\n- latte\n- pane\n\n1. primo\n2. secondo\n");
});
test("Documento nuovo: il PDF ha il testo, va a capo e continua su più pagine", () => {
  const file = Object.fromEntries(["Carlito-R", "Carlito-B"].map((n) => [n, new Uint8Array(fs.readFileSync(`node_modules/@expo-google-fonts/carlito/${n.endsWith("B") ? "700Bold" : "400Regular"}/Carlito_${n.endsWith("B") ? "700Bold" : "400Regular"}.ttf`))]));
  const lungo = [...righe, ...Array.from({ length: 70 }, (_, i) => ({ k: "p", r: [z(`Riga numero ${i} ` + "parola ".repeat(20), { f: "Carlito" })] }))];
  const r = nuovoInPdf(mupdf, lungo, file, "Prova"), d = mupdf.Document.openDocument(r.by, "application/pdf");
  assert.ok(r.pagine > 1 && d.countPages() === r.pagine);
  const t = Array.from({ length: r.pagine }, (_, i) => d.loadPage(i).toStructuredText().asText()).join("\n");
  for (const s of ["Spesa di casa", "perché no, 12 €.", "• latte", "2.", "secondo", "Riga numero 69"]) assert.ok(t.replace(/[ \t]+/g, " ").includes(s) || t.includes(s.replace("• ", "")), s);
});
test("Documento nuovo: le tabulazioni incollate restano colonne", () => {
  const r = nuovoInPdf(mupdf, ["1/2/30\t10,5", "28/11/30\t11,0", "3/4/31\t\t12,5"].map((s) => ({ k: "p", r: [z(s)] })), {}, "Colonne"), d = mupdf.Document.openDocument(r.by, "application/pdf");
  const dove = []; let riga = [], cosa = "";
  d.loadPage(0).toStructuredText().walk({ beginLine() { riga = []; cosa = ""; }, onChar(c, o) { cosa += c; riga.push(o[0]); }, endLine() { dove.push([cosa, riga]); } });
  const t = dove.map((x) => x[0]).join("\n"), xDi = (n) => { for (const [s, x] of dove) if (s.includes(n)) return x[s.indexOf(n)]; };
  assert.ok(!t.includes("3010,5"), t);
  assert.ok(Math.abs(xDi("10,5") - xDi("11,0")) < 0.5, "stessa colonna");
  assert.ok(xDi("12,5") > xDi("10,5") + 20, "due tabulazioni, colonna dopo");
});
