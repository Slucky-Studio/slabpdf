// Dispone paragrafi e tabelle su pagine, con le regole di Word: a capo, tabulazioni, giustificato, righe che non restano sole.
// Un "pezzo" è una striscia alta `h` che sa disegnarsi: { h, disegna(g, x, y), prima, dopo, ... }.
const TAB = 35.4;
/** Atomi di un paragrafo: parole, spazi, tabulazioni, immagini, a capo. */
function atomi(k, P) {
  const out = [];
  for (const z of P.pezzi) {
    if (z.t !== "testo") { out.push(z.t === "img" ? { ...z, w: z.w } : z); continue; }
    for (const s of z.s.match(/ +|[^ ]*?[-–—/](?=[^\s\d])|[^ ]+/g) || []) out.push({ t: s[0] === " " ? "sp" : "p", s, st: z.st, w: k.largo(s, z.st), link: z.link, rompi: /[-–—/]$/.test(s) });
  }
  return out;
}
function inRighe(k, P, largo) {
  const { sx = 0, dx = 0, prima = 0 } = P.ind || {}, max = largo - dx, stop = [...(P.tab || [])].sort((a, b) => a.x - b.x), righe = [];
  let r, x, tab;
  const nuova = (rientro) => { r = { a: [], x0: rientro, fine: "" }; x = rientro; tab = null; };
  const chiudi = (fine) => { r.fine = fine; r.x = x; righe.push(r); nuova(sx); };
  nuova(sx + prima);
  if (P.lista) { const w = k.largo(P.lista.s, P.lista.st); r.lista = P.lista; const dopo = x + w, st = P.lista.dopo; let v = st === "space" ? dopo + k.largo(" ", P.lista.st) : st === "nothing" ? dopo : prima < 0 && dopo <= sx + 0.5 ? sx : stop.find((q) => q.x > dopo)?.x ?? (Math.floor(dopo / TAB) + 1) * TAB; r.dalista = x; if (P.lista.al === "right") r.dalista = x - w; x = v; r.x0 = v; }
  const metti = (a) => { if (tab) { tab.seg += a.w; x = tab.al === "right" || tab.al === "decimal" ? Math.max(tab.x0 + tab.seg, tab.x) : tab.al === "center" ? Math.max(tab.x0 + tab.seg, tab.x + tab.seg / 2) : tab.x + tab.seg; } else x += a.w; r.a.push(a); };
  const A = atomi(k, P);
  for (let i = 0; i < A.length; i++) {
    const a = A[i];
    if (a.t === "br") { chiudi("br"); continue; }
    if (a.t === "salto") { chiudi("salto"); r.salto = a.tipo; righe[righe.length - 1].vuotaSalto = !righe[righe.length - 1].a.length; continue; }
    if (a.t === "tab") {
      let q = stop.find((z) => z.x > x + 0.5 && z.al !== "clear"); if (sx > x + 0.5 && (!q || q.x > sx)) q = { x: sx, al: "left" }; q ||= { x: (Math.floor((x + 0.5) / TAB) + 1) * TAB, al: "left" };
      if (q.x > max + 0.5 && q.al === "left") { if (r.a.length) chiudi("a"); continue; }
      tab = { t: "tab", x0: x, x: Math.min(q.x, Math.max(max, x)), al: q.al, seg: 0, punti: q.punti, st: a.st }; r.a.push(tab); if (q.al === "left") x = q.x; continue;
    }
    if (a.t === "sp") { metti(a); continue; }
    // la parola può essere fatta di più tratti con stili diversi: si sposta tutta insieme
    let j = i, w = 0; for (; j < A.length && (A[j].t === "p" || A[j].t === "campo"); j++) { w += A[j].w; if (A[j].rompi) { j++; break; } } if (j === i) { j = i + 1; w = a.w; }
    const seg = tab && tab.al !== "left" ? Math.max(tab.x0 + tab.seg + w, tab.al === "center" ? tab.x + (tab.seg + w) / 2 : 0) : x + w;
    if (seg > max + 0.05) {
      if (r.a.some((z) => z.t !== "sp") ) { while (r.a.at(-1)?.t === "sp") x -= r.a.pop().w; chiudi("a"); }
      if (a.t === "p" && x + w > max + 0.05) { // parola più lunga della riga: si spezza
        for (let q = i; q < j; q++) { const z = A[q]; if (z.t !== "p") { metti(z); continue; } let s = ""; for (const c of z.s) { if (s && x + k.largo(s + c, z.st) > max) { metti({ ...z, s, w: k.largo(s, z.st) }); chiudi("a"); s = ""; } s += c; } if (s) metti({ ...z, s, w: k.largo(s, z.st) }); }
        i = j - 1; continue;
      }
    }
    for (let q = i; q < j; q++) metti(A[q]); i = j - 1;
  }
  chiudi("fine"); const u = righe.at(-1); if (u.salto && !u.a.length && righe.length > 1 && !P.spostaFine) { righe.pop(); righe.at(-1).saltoDopo = u.salto; } // il segno di paragrafo resta sulla pagina del salto
  return righe;
}
/** Un paragrafo diventa una riga per pezzo. */
export function paragrafo(k, P, largo) {
  const righe = inRighe(k, P, largo), base = P.st, { sx = 0, dx = 0, prima = 0 } = P.ind || {}, max = largo - dx, out = [];
  for (const [i, r] of righe.entries()) {
    let su = 0, giu = 0, im = 0; const conta = (st) => { const [a, b] = k.forma(st); su = Math.max(su, a + (st.su || 0)); giu = Math.max(giu, b - (st.su || 0)); };
    for (const a of r.a) a.t === "img" ? (im = Math.max(im, a.h)) : a.st && conta(a.st); if (r.lista) conta(r.lista.st); if (!su || !r.a.length) conta(base);
    let h = su + giu; const v = P.inter; if (v?.tipo === "exact") { su = (su / h) * v.v; h = v.v; } else if (v?.tipo === "atLeast") { if (v.v > h) { su += v.v - h; h = v.v; } } else if (v) { const e = h * (v.v - 1); h += e; su += e > 0 ? 0 : e; }
    if (im > su && v?.tipo !== "exact") { h += im - su; su = im; }
    const ult = r.fine === "fine" || r.fine === "br" || r.fine === "salto", a = [...r.a]; while (a.length && a.at(-1).t === "sp" && !(a.at(-1).st.u && ult)) a.pop();
    out.push({
      h, tipo: "riga", salto: r.salto, prima: i ? 0 : P.prima || 0, dopo: i === righe.length - 1 ? P.dopo || 0 : 0, par: P, i, n: righe.length, inutile: r.vuotaSalto && (righe.length > 1 || r.saltoDopo), saltoDopo: r.saltoDopo,
      disegna(g, X, y, campi) {
        const Lx = X + Math.min(sx, sx + prima, r.dalista ?? sx), sf = P.bordi || {}, my = (b) => (b?.spazio || 0) + 0.2;
        if (P.sfondo) k.fondo(g, Lx - my(sf.sx), y, X + max - Lx + 2 * my(sf.sx), h + 0.3, P.sfondo);
        const yB = y + su; if (r.lista) k.testo(g, r.lista.s, X + r.dalista, yB, r.lista.st);
        // larghezze definitive (i campi, come il numero di pagina, si sanno solo adesso)
        const L = a.map((z) => (z.t === "campo" ? { ...z, t: "p", s: String(campi?.[z.nome] ?? z.s), w: k.largo(String(campi?.[z.nome] ?? z.s), z.st) } : z)), ultTab = L.map((z) => z.t).lastIndexOf("tab");
        const pos = []; let x = r.x0; for (let j = 0; j < L.length; j++) { const z = L[j]; if (z.t === "tab") { let seg = 0; for (let q = j + 1; q < L.length && L[q].t !== "tab"; q++) seg += L[q].w; const da = x; x = z.al === "right" || z.al === "decimal" ? Math.max(x, z.x - seg) : z.al === "center" ? Math.max(x, z.x - seg / 2) : z.x; pos.push(da); if (z.punti) { const p = z.punti, w = k.largo(p, z.st), n = Math.floor((x - da - 2) / w); if (n > 0) k.testo(g, p.repeat(n), X + x - n * w - 1, yB, z.st); } } else { pos.push(x); x += z.w; } }
        const resto = max - x; let sposta = 0, piu = 0;
        if (P.al === "center" && ultTab < 0) sposta = resto / 2; else if (P.al === "right" && ultTab < 0) sposta = resto; else if (P.al === "both" && !ult && resto > 0) { const sp = L.slice(ultTab + 1).reduce((t, z) => t + (z.t === "sp" ? z.s.length : 0), 0); if (sp) piu = resto / sp; }
        let agg = 0; let tr = null; const scrivi = () => { if (tr) { k.testo(g, tr.s, tr.x, yB, tr.st); tr = null; } };
        L.forEach((z, j) => {
          const zx = X + pos[j] + sposta + agg; if (z.t === "tab") { scrivi(); return; } let w = z.w;
          if (z.t === "img") { scrivi(); if (z.im) k.figura(g, z.im, zx, yB - z.h, z.w, z.h, z.giro); return; }
          if (z.t === "sp" && piu && j > ultTab) { w += piu * z.s.length; agg += piu * z.s.length; }
          const st = z.st, c = st.c;
          if (st.ev) { scrivi(); k.fondo(g, zx, yB - c * 0.85 - (st.su || 0), w + 0.2, c * 1.12, st.ev); }
          if (z.t === "p" || !piu) { if (tr && tr.st === st) tr.s += z.s; else { scrivi(); tr = { s: z.s, x: zx, st }; } if (piu) { tr.s += L[j + 1]?.t === "sp" && L[j + 1].st === st ? " " : ""; scrivi(); } } else scrivi();
          if (st.u) k.riga(g, zx, yB + c * 0.11 - (st.su || 0), zx + w, yB + c * 0.11 - (st.su || 0), c * 0.055, st.col);
          if (st.ba) k.riga(g, zx, yB - c * 0.27 - (st.su || 0), zx + w, yB - c * 0.27 - (st.su || 0), c * 0.055, st.col);
          if (z.link) g.link.push([zx, y, w, h, z.link]);
        }); scrivi();
        const l = (b, x0, y0, x1, y1) => b && k.riga(g, x0, y0, x1, y1, b.w, b.col, b.tipo), a0 = Lx - my(sf.sx), a1 = X + max + my(sf.dx);
        if (!i) l(sf.su, a0, y - (sf.su?.spazio || 0), a1, y - (sf.su?.spazio || 0)); if (i === righe.length - 1) l(sf.giu, a0, y + h + (sf.giu?.spazio || 0), a1, y + h + (sf.giu?.spazio || 0)); l(sf.sx, a0, y, a0, y + h); l(sf.dx, a1, y, a1, y + h);
        for (const o of (!i && P.sopra) || []) o(g, X, y);
      },
    });
  }
  return out;
}
/** Tabella. T: { col: [larghezze], x, righe: [{ alta, esatta, testa, intera, celle: [{ da, n, blocchi, sfondo, bordi: {su,giu,sx,dx}, va, margini, giu: righe unite sotto }] }] } */
export function tabella(k, T) {
  const X = [T.x || 0]; for (const w of T.col) X.push(X.at(-1) + w);
  const righe = T.righe.map((r) => { const celle = r.celle.map((c) => { const m = c.margini, w = X[c.da + c.n] - X[c.da]; let y = m.su; const l = []; for (const p of stendi(k, c.blocchi || [], Math.max(4, w - m.sx - m.dx))) { y += p.prima || 0; l.push({ y, p }); y += p.h + (p.dopo || 0); } return { ...c, w, l, h: y + m.giu }; }); return { ...r, celle, h: Math.max(r.alta || 0, r.esatta ? 0 : Math.max(0, ...celle.map((c) => (c.righe > 1 ? 0 : c.h)))) || 1 }; });
  // una cella unita in verticale allunga l'ultima delle sue righe
  righe.forEach((r, i) => r.celle.forEach((c) => { if (c.righe > 1) { const u = Math.min(righe.length, i + c.righe), t = righe.slice(i, u).reduce((s, q) => s + q.h, 0); if (c.h > t) righe[u - 1].h += c.h - t; } }));
  const teste = []; for (const r of righe) if (r.testa) teste.push(r); else break;
  const pezzo = (r, i) => ({
    h: r.h, tipo: "tab", prima: 0, dopo: 0, teste: !r.testa && teste.length ? teste : null, testa: r.testa, pezzoDi: pezzo, r, i,
    disegna(g, x, y, campi) {
      for (const c of r.celle) if (c.sfondo && !c.sotto) { const H = c.righe > 1 ? righe.slice(i, i + c.righe).reduce((s, q) => s + q.h, 0) : r.h; k.fondo(g, x + X[c.da], y, c.w, Math.min(H, g.fondo ? g.fondo - y : H), c.sfondo); }
      for (const c of r.celle) { if (c.sotto || !c.l.length) continue; const H = c.righe > 1 ? righe.slice(i, i + c.righe).reduce((s, q) => s + q.h, 0) : r.h, spazio = H - c.h, dy = r.tagliata || spazio <= 0 ? 0 : c.va === "center" ? spazio / 2 : c.va === "bottom" ? spazio : 0; const f = () => { for (const { y: yy, p } of c.l) p.disegna(g, x + X[c.da] + c.margini.sx, y + yy + dy, campi); }; r.esatta ? k.ritaglia(g, x + X[c.da], y, c.w, r.h, f) : f(); }
      for (const c of r.celle) { const b = c.bordi, x0 = x + X[c.da], x1 = x0 + c.w, l = (q, ...z) => q && k.riga(g, ...z, q.w, q.col, q.tipo); if (!c.sotto) l(b.su, x0, y, x1, y); if (!c.continua) l(b.giu, x0, y + r.h, x1, y + r.h); l(b.sx, x0, y, x0, y + r.h); l(b.dx, x1, y, x1, y + r.h); }
    },
    /** Taglia la riga: sopra quello che ci sta in `spazio`, sotto il resto. */
    spezza(spazio) {
      if (r.intera || r.esatta || r.testa) return null; const A = [], B = []; let h = 0, hB = 0, qualcosa = false;
      for (const c of r.celle) { const su = [], giu = []; let y0 = null; for (const z of c.l) if (y0 === null && z.y + z.p.h + c.margini.giu <= spazio) su.push(z); else { y0 ??= z.y - c.margini.su - (z.p.prima || 0); giu.push({ y: z.y - y0, p: z.p }); } if (su.length) qualcosa = true; const uh = su.length ? su.at(-1).y + su.at(-1).p.h + c.margini.giu : 0; h = Math.max(h, uh); hB = Math.max(hB, giu.length ? giu.at(-1).y + giu.at(-1).p.h + c.margini.giu : 0); A.push({ ...c, l: su, righe: 1 }); B.push({ ...c, l: giu, righe: 1 }); }
      if (!qualcosa || !hB) return null; return [pezzo({ ...r, celle: A, h, tagliata: 1 }, i), pezzo({ ...r, celle: B, h: hB, tagliata: 1 }, i)];
    },
  });
  return righe.map(pezzo);
}
/** Blocchi (paragrafi `{ pezzi }`, tabelle `{ righe }`) in una colonna larga `largo`. */
export function stendi(k, blocchi, largo) {
  const out = []; let su = null;
  for (const b of blocchi) {
    if (b.righe) { const l = tabella(k, typeof b.adatta === "function" ? b.adatta(largo) : b); if (l.length) { l[0].prima = b.prima || 0; l.at(-1).dopo = b.dopo || 0; } out.push(...l); su = null; continue; }
    const l = paragrafo(k, b, largo); if (su && b.vicini && su.stile === b.stile && su.vicini) { l[0].prima = 0; out.at(-1).dopo = 0; } out.push(...l); su = b;
  }
  return out;
}
/** Mette i pezzi nelle colonne delle pagine. `S`: { nuova() → { g, x, su, giu, primo } (colonna successiva) }. `da`: colonna già cominciata. */
export function impagina(pezzi, S, da) {
  let c = da || S.nuova(), y = c.y ?? c.su, pieno = !!da && y > c.su + 0.1, ult = 0, attesa = null;
  const avanti = (tipo) => { c = S.nuova(tipo); y = c.su; pieno = false; ult = 0; };
  for (let i = 0; i < pezzi.length; i++) {
    let p = pezzi[i]; const vai = p.salto || attesa; attesa = null; if (vai) avanti(vai); if (p.saltoDopo) attesa = p.saltoDopo; if (p.par?.nuovaPagina && !p.i && pieno) avanti("page"); if (p.inutile) continue;
    let prima = pieno || p.par?.nuovaPagina ? p.prima || 0 : 0; const sta = (h) => y + ult + h <= c.giu + 0.2;
    if (pieno) {
      let serve = p.h;
      if (p.tipo === "riga") { // titoli attaccati al testo che segue, mai una riga sola in fondo o in cima
        const resta = p.n - p.i; if ((!p.i && p.n > 1) || resta === 2) serve = p.h + (pezzi[i + 1]?.h || 0); if (!p.i && p.par.intero) serve = pezzi.slice(i, i + p.n).reduce((s, q) => s + q.h, 0);
        if (!p.i && p.par.colProssimo) { let j = i; serve = 0; for (let n = 0; j < pezzi.length && n < 40; n++) { const q = pezzi[j]; serve += q.h + (q.prima || 0) + (q.dopo || 0); j++; if (!(q.par?.colProssimo)) { if (q.n > 1 && pezzi[j]) serve += pezzi[j].h; break; } } if (serve > (c.giu - c.su) * 0.7) serve = p.h; }
      } else if (p.r?.celle.some((q) => q.righe > 1)) { const n = Math.max(...p.r.celle.map((q) => q.righe || 1)); const t = pezzi.slice(i, i + n).reduce((s, q) => s + q.h, 0); if (t < (c.giu - c.su) * 0.6) serve = t; }
      if (p.testa && pezzi[i + 1]?.tipo === "tab") serve += Math.min(pezzi[i + 1].h, 60);
      if (!sta(prima + serve)) {
        const libero = c.giu - y - ult - prima; let t = p.spezza && p.h > (c.giu - c.su) * 0.25 && libero > 40 ? p.spezza(libero) : null;
        if (t) { pezzi.splice(i, 1, ...t); p = t[0]; } else { avanti(); prima = 0; if (p.teste) for (const r of p.teste) { const q = p.pezzoDi(r, 0); q.disegna(c.g, c.x, y); y += q.h; pieno = true; } }
      }
    }
    if (p.h > c.giu - y && p.spezza) { const t = p.spezza(c.giu - y - prima); if (t) { pezzi.splice(i, 1, ...t); p = t[0]; } }
    y += ult + prima; c.g.fondo = c.giu + 1; p.disegna(c.g, c.x, y); y += p.h; ult = p.dopo || 0; pieno = true;
  }
  return { ...c, y: y + ult };
}
export const alto = (pezzi) => pezzi.reduce((s, p) => s + (p.prima || 0) + p.h + (p.dopo || 0), 0);
