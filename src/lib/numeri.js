// Numeri e date: come li mostra Excel (in italiano) e come si riconoscono in un testo.
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"], GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
export const PRONTI = { 0: "General", 1: "0", 2: "0.00", 3: "#,##0", 4: "#,##0.00", 9: "0%", 10: "0.00%", 11: "0.00E+00", 12: "# ?/?", 13: "# ??/??", 14: "dd/mm/yyyy", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 18: "h:mm AM/PM", 19: "h:mm:ss AM/PM", 20: "hh:mm", 21: "hh:mm:ss", 22: "dd/mm/yyyy hh:mm", 37: "#,##0;-#,##0", 38: "#,##0;[Red]-#,##0", 39: "#,##0.00;-#,##0.00", 40: "#,##0.00;[Red]-#,##0.00", 41: "#,##0;-#,##0;\"-\"", 42: "#,##0 €;-#,##0 €;\"-\" €", 43: "#,##0.00;-#,##0.00;\"-\"??", 44: "#,##0.00 €;-#,##0.00 €;\"-\"?? €", 45: "mm:ss", 46: "[h]:mm:ss", 47: "mm:ss.0", 48: "##0.0E+0", 49: "@" };
const sezioni = (s) => { const l = [""]; let v = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '"') v = !v; if (c === "\\" && !v) { l[l.length - 1] += c + (s[++i] ?? ""); continue; } if (c === ";" && !v) l.push(""); else l[l.length - 1] += c; } return l; };
const nudo = (s) => s.replace(/"[^"]*"|\\.|_.|\*./g, "").replace(/\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, "");
export const eData = (fmt) => { const n = nudo(sezioni(fmt)[0]); return !/^general$/i.test(n.trim()) && /[ymdhs]/i.test(n) && !/[#0?]\s*[,.]?[#0?]*[^:.\]\d]*$/.test(n.replace(/s\.0+/i, "s")); };
const migliaia = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export function generale(v) { if (!isFinite(v)) return String(v); const a = Math.abs(v); if (a && (a >= 1e11 || a < 1e-9)) return v.toExponential(5).replace(/\.?0+e/, "e").replace("e", "E").replace(".", ",").replace(/E([+-])(\d)$/, "E$10$2"); return String(+v.toPrecision(a >= 1 ? 11 : 9)).replace(/^(-?)(\d+)e-(\d+)$/, (t) => (+t).toFixed(10)).replace(".", ","); }
/** Da numero di serie di Excel a data. */
export function daSerie(v, d1904) { const n = v + (d1904 ? 1462 : 0), ms = Math.round(((n < 60 ? n + 1 : n) - 25569) * 86400000); return new Date(ms); }
function data(v, fmt, d1904) {
  const d = daSerie(v, d1904), dodici = /AM\/PM|A\/P/i.test(fmt), p = (n, k) => String(n).padStart(k, "0"); let oraPrima = false, h = d.getUTCHours();
  const t = fmt.match(/"[^"]*"|\\.|_.|\*.|\[[^\]]*\]|AM\/PM|A\/P|y+|m+|d+|h+|s+(?:\.0+)?|./gi) || [];
  return t.map((x, i) => {
    if (x[0] === '"') return x.slice(1, -1); if (x[0] === "\\") return x[1]; if (x[0] === "_") return " "; if (x[0] === "*") return "";
    if (x[0] === "[") { const k = x[1].toLowerCase(); if (/^\[h+\]$/i.test(x)) { oraPrima = true; return String(Math.floor(v * 24 + 1e-9)); } if (/^\[m+\]$/i.test(x)) return String(Math.floor(v * 1440 + 1e-7)); if (/^\[s+\]$/i.test(x)) return String(Math.floor(v * 86400 + 1e-5)); return k && ""; }
    if (/^(AM\/PM|A\/P)$/i.test(x)) return h < 12 ? "AM" : "PM"; const n = x.length;
    switch (x[0].toLowerCase()) {
      case "y": return n > 2 ? String(d.getUTCFullYear()) : p(d.getUTCFullYear() % 100, 2);
      case "d": return n === 1 ? String(d.getUTCDate()) : n === 2 ? p(d.getUTCDate(), 2) : n === 3 ? GIORNI[d.getUTCDay()].slice(0, 3) : GIORNI[d.getUTCDay()];
      case "h": oraPrima = true; return p(dodici ? h % 12 || 12 : h, n > 1 ? 2 : 1);
      case "s": { oraPrima = false; const dec = (/\.(0+)/.exec(x)?.[1] || "").length; return p(d.getUTCSeconds(), n > 1 ? 2 : 1) + (dec ? "," + p(d.getUTCMilliseconds(), 3).slice(0, dec) : ""); }
      case "m": { const dopo = t.slice(i + 1).find((z) => /^[ymdhs]/i.test(z)); if (n < 3 && (oraPrima || /^s/i.test(dopo || ""))) { oraPrima = false; return p(d.getUTCMinutes(), n); } const m = d.getUTCMonth(); return n === 1 ? String(m + 1) : n === 2 ? p(m + 1, 2) : n === 3 ? MESI[m].slice(0, 3) : n === 5 ? MESI[m][0].toUpperCase() : MESI[m]; }
    } return x;
  }).join("");
}
function frazione(v, f) { const cifre = Math.min(3, /\/\s*([?#0]+)/.exec(f)?.[1].length || 1), fisso = +/\/\s*(\d+)/.exec(f)?.[1] || 0, a = Math.abs(v), i = Math.floor(a), r = a - i; let m = [0, 1, r]; for (let d = fisso || 1; d <= (fisso || 10 ** cifre - 1); d++) { const n = Math.round(r * d), e = Math.abs(r - n / d); if (e < m[2] - 1e-9) m = [n, d, e]; } const seg = v < 0 ? "-" : ""; return m[0] === m[1] && m[0] ? seg + (i + 1) : m[0] ? `${seg}${i ? i + " " : ""}${m[0]}/${m[1]}` : seg + i; }
/** Valore + formato → { s, col } come lo mostra Excel. */
export function mostra(v, fmt = "General", d1904) {
  const S = sezioni(fmt); if (typeof v === "string") { const t = S[3] ?? (S[0].includes("@") ? S[0] : null); return { s: t ? t.replace(/"([^"]*)"|\\(.)|_.|\*.|\[[^\]]*\]/g, (_, a, b) => a ?? b ?? "").replace(/@/g, () => v) : v }; }
  const cond = S.map((s) => /\[(<=|>=|<>|<|>|=)(-?[\d.]+)\]/.exec(s)), prova = (c) => ({ "<": v < c[2], ">": v > c[2], "<=": v <= c[2], ">=": v >= c[2], "=": v === +c[2], "<>": v !== +c[2] })[c[1]]; let i, seg = false;
  if (cond.some(Boolean)) { i = cond.findIndex((c) => c && prova(c)); if (i < 0) i = Math.max(0, cond.findIndex((c) => !c)); seg = v < 0; } else { i = v < 0 && S.length > 1 ? 1 : v === 0 && S.length > 2 ? 2 : 0; seg = v < 0 && i === 0; }
  let s = S[i]; const col = { red: "FF0000", rosso: "FF0000", blue: "0000FF", blu: "0000FF", green: "00B050", verde: "00B050", black: "000000", white: "FFFFFF", yellow: "FFFF00", magenta: "FF00FF", cyan: "00FFFF" }[/\[(\w+)\]/.exec(s)?.[1].toLowerCase()];
  if (eData(fmt)) { if (v < 0) return { s: "#####", col }; return { s: data(v, s, d1904).trim(), col }; }
  s = s.replace(/\[\$([^\]-]*)[^\]]*\]/g, (_, x) => `"${x}"`).replace(/\[[^\]]*\]/g, ""); if (!nudo(s).trim()) return { s: s.replace(/"([^"]*)"|\\(.)|_.|\*./g, (_, a, b) => a ?? b ?? "").trim(), col };
  if (/general/i.test(s)) return { s: s.replace(/"([^"]*)"|\\(.)|general/gi, (t, a, b) => (/^general$/i.test(t) ? (seg ? "-" : "") + generale(Math.abs(v)) : a ?? b)).trim(), col };
  const n = nudo(s); if (/[?#0]\s*\/\s*[?#\d]/.test(n)) return { s: frazione(v, n), col };
  // il primo gruppo di segnaposto porta il numero, il resto è testo attorno
  let x = Math.abs(v); const pc = (n.match(/%/g) || []).length; x *= 100 ** pc; const corpo = /[#0?][#0?,]*(?:\.[#0?]*)?(?:E[+-]?0+)?/i.exec(n)?.[0]; if (!corpo) return { s: (seg ? "-" : "") + s.replace(/"([^"]*)"|\\(.)|_.|\*./g, (_, a, b) => a ?? b ?? "").trim(), col };
  const code = /(,+)(?=\.|$)/.exec(corpo); if (code) x /= 1000 ** code[1].length; let num; const [int, dec = ""] = corpo.replace(/E.*$/i, "").split(".");
  if (/E/i.test(corpo)) num = x.toExponential(dec.length).replace(/e([+-])(\d+)$/, (_, a, b) => `E${a}${b.padStart(2, "0")}`).replace(".", ","); else { let [a, b = ""] = (+(x + "e" + dec.length) < 1e21 ? (Math.round(+(x + "e" + dec.length)) / 10 ** dec.length).toFixed(dec.length) : x.toFixed(dec.length)).split("."); const min = (int.match(/0/g) || []).length; a = a === "0" && !min ? "" : a.padStart(min, "0"); for (let k = dec.length - 1; k >= 0 && dec[k] !== "0" && b[k] === "0"; k--) b = b.slice(0, k); num = (/[#0?],[#0?]/.test(int) ? migliaia(a) : a) + (b ? "," + b : ""); }
  let messo = false; const out = s.replace(/"([^"]*)"|\\(.)|_(.)|\*.|[#0?][#0?,]*(?:\.[#0?]*)?(?:E[+-]?0+)?/gi, (t, a, b, c) => (a !== undefined ? a : b !== undefined ? b : c !== undefined ? " " : t[0] === "*" ? "" : messo ? "" : ((messo = true), num)));
  return { s: ((seg && /[1-9]/.test(num) ? "-" : "") + out).replace(/\s+$/, "").trimStart(), col };
}
const MESE3 = Object.fromEntries(MESI.map((m, i) => [m.slice(0, 3), i + 1]));
const serie = (a, m, g) => { if (a < 100) a += a < 50 ? 2000 : 1900; const d = new Date(Date.UTC(a, m - 1, g)); return a >= 1901 && a < 2200 && d.getUTCMonth() === m - 1 && d.getUTCDate() === g ? d.getTime() / 86400000 + 25569 : null; };
/** Testo letto da un PDF → { v, fmt } se è un numero, una percentuale, un importo o una data; altrimenti null (codici, telefoni e zeri iniziali restano testo). */
export function valore(testo) {
  const t = testo.replace(/[\u00a0\u202f]/g, " ").trim(); if (!t || t.length > 32 || !/\d/.test(t)) return null; let m;
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(t))) { const v = +m[2] <= 12 && !(t.includes(".") && m[3].length === 2 && false) ? serie(+m[3], +m[2], +m[1]) : null; return v ? { v, fmt: "dd/mm/yyyy" } : null; }
  if ((m = /^(\d{1,2}) (\p{L}{3,9})\.? (\d{4})$/u.exec(t)) && MESE3[m[2].slice(0, 3).toLowerCase()]) { const v = serie(+m[3], MESE3[m[2].slice(0, 3).toLowerCase()], +m[1]); return v ? { v, fmt: "dd/mm/yyyy" } : null; }
  m = /^([-–−+(]?)\s*(€|EUR|\$|£)?\s*([-–−+]?)\s*(\d[\d.,' ]*)\s*(%|€|EUR|\$|£)?\s*([-–−)]?)$/i.exec(t); if (!m) return null;
  let n = m[4].trim(); const val = m[2] || (m[5] !== "%" && m[5]) || "", pc = m[5] === "%"; if (m[1] === "(" !== (m[6] === ")")) return null; let dec = 0, num;
  const it = /^(\d{1,3}(?:[. ']\d{3})+|\d+)(?:,(\d+))?$/.exec(n), en = /^(\d{1,3}(?:,\d{3})+|\d+)\.(\d+)$/.exec(n) || /^(\d{1,3}(?:,\d{3}){2,})$/.exec(n);
  if (it && !(en && en[2]?.length !== 3 && !/[,]/.test(n) && /\.\d{1,2}$/.test(n))) { num = it[1].replace(/\D/g, ""); dec = it[2]?.length || 0; if (dec) num += "." + it[2]; } else if (en) { num = en[1].replace(/\D/g, ""); dec = en[2]?.length || 0; if (dec) num += "." + en[2]; } else return null;
  if (/^0\d/.test(num) || num.replace(/\D/g, "").length > 15 || (/^\+/.test(t) && num.length > 7) || (n.includes(" ") && !dec && !val)) return null; const neg = /[-–−(]/.test(m[1] + m[3] + m[6]); let v = +num * (neg ? -1 : 1); if (pc) v = +(v / 100).toPrecision(15);
  const mig = /\d[. ',]\d{3}(?!\d)/.test(n) && +num >= 1000, f0 = (mig || val ? "#,##0" : "0") + (dec ? "." + "0".repeat(Math.min(dec, 6)) : ""); return { v, fmt: pc ? f0 + "%" : val ? `${f0} "${/eur/i.test(val) ? "€" : val}"` : dec || mig ? f0 : "General" };
}
