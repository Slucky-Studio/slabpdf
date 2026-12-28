/* ---- effetto pressione su tutti i pulsanti ---- */
{let b=null,t0=0,x,y;const via=()=>{const k=b;b=null;if(k)setTimeout(()=>k.classList.remove('pigiato'),Math.max(0,140-(performance.now()-t0)))};
document.addEventListener('pointerdown',e=>{via();const k=e.target.closest('button,.flista label');if(!k||k.disabled)return;b=k;t0=performance.now();x=e.clientX;y=e.clientY;k.classList.add('pigiato')});
document.addEventListener('pointermove',e=>{if(b&&Math.hypot(e.clientX-x,e.clientY-y)>12)via()});for(const v of ['pointerup','pointercancel'])document.addEventListener(v,via);document.addEventListener('touchstart',()=>{},{passive:true});
// chi ridisegna la sua barra al tocco butta via il pulsante premuto: l'effetto passa a quello nuovo
document.addEventListener('click',e=>{const k=e.target.closest('button');if(!k)return;const s=[...k.attributes].filter(a=>a.name.startsWith('data-')).map(a=>`[${a.name}="${CSS.escape(a.value)}"]`).join('');if(s)setTimeout(()=>{const n=!k.isConnected&&document.querySelector('button'+s);if(!n)return;n.classList.add('pigiato');setTimeout(()=>n.classList.remove('pigiato'),160)},0)},true)}
/* ---- scorrere fra le pagine ----
   Pagine interne: verso destra, da qualunque punto, per tornare indietro.
   Quattro pagine principali: solo dalla barra in basso o dai bordi, per passare a quella accanto. */
export function scorri(ui) {
  const app = document.querySelector("#app"), SCHEDE = ["home", "str", "sal", "imp"], el = (i) => document.getElementById(i), BORDO = 24;
  const barra = el("barra"), pillola = document.createElement("i"); pillola.id = "pillola"; barra.prepend(pillola);
  /** `pos` = posizione fra le quattro pagine (anche a metà). Colore e risalto cambiano già a metà strada. */
  const indica = (pos, anima) => { pillola.classList.toggle("anima", !!anima); pillola.style.transform = `translateX(${pos * 100}%)`; const q = SCHEDE[Math.round(pos)]; barra.querySelectorAll("button").forEach((b) => (b.dataset.vai === q ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"))); };
  ui.indica = (id) => { const i = SCHEDE.indexOf(id); if (i >= 0) indica(i, true); };
  let x0, y0, t0, st = 0, cur, pre, W, scheda, verso;
  const pulisci = () => { for (const s of [cur, pre]) if (s) { s.classList.remove("trascina", "assesta"); s.style.transform = s.style.zIndex = s.style.transitionDuration = ""; } };
  app.addEventListener("touchstart", (e) => {
    if (st === 3) return; st = 0; if (e.touches.length > 1 || document.querySelector(".fogliob.on")) return;
    const t = e.target; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; W = app.clientWidth; scheda = SCHEDE.includes(ui.qui);
    const x = x0 - app.getBoundingClientRect().left;
    if (scheda) { if (!t.closest("#barra") && x > BORDO && x < W - BORDO) return; }
    else if (t.closest("input,textarea,[contenteditable],.filtri,.fila,.sfoglia,#sopz,.presa,#area,.banco,.zoomato,[data-ord],.letto")) return;
    t0 = performance.now(); st = 1;
  }, { passive: true });
  app.addEventListener("touchmove", (e) => {
    if (!st || st === 3) return; const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
    if (st === 1) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { st = 0; return; } if (Math.abs(dx) < 10) return;
      verso = Math.sign(dx); const dove = scheda ? SCHEDE[SCHEDE.indexOf(ui.qui) - verso] : verso > 0 ? ui.via[ui.via.length - 1] || "home" : null; if (!dove) { st = 0; return; }
      st = 2; cur = el(ui.qui); pre = el(dove); cur.classList.add("trascina"); pre.classList.add("trascina");
      if (!scheda) { cur.style.zIndex = 14; if (!SCHEDE.includes(pre.id)) pre.style.zIndex = 13; else el("barra").hidden = el("luce").hidden = false; }
    }
    e.preventDefault(); const d = verso * Math.max(0, verso * dx - 10); if (scheda) indica(SCHEDE.indexOf(ui.qui) - d / W); cur.style.transform = `translateX(${d}px)`; pre.style.transform = `translateX(${scheda ? d - verso * W : 0}px)`;
  }, { passive: false });
  const fine = (e) => {
    if (st !== 2) { if (st !== 3) st = 0; return; } st = 3;
    const d = verso * ((e.changedTouches[0]?.clientX ?? x0) - x0), ok = e.type === "touchend" && (d > W * 0.33 || (d > 40 && d / (performance.now() - t0) > 0.4)), qua = ui.qui, c = cur, p = pre;
    for (const s of [c, p]) { s.classList.remove("trascina"); s.classList.add("assesta"); } c.getBoundingClientRect();
    if (scheda) indica(SCHEDE.indexOf(ok ? p.id : qua), true);
    // il tempo di assestamento segue la distanza che resta: un gesto quasi finito si chiude subito
    const ms = Math.round(Math.max(90, Math.min(200, ((ok ? W - d : Math.max(0, d)) / W) * 260))); c.style.transitionDuration = p.style.transitionDuration = ms + "ms";
    c.style.transform = `translateX(${ok ? verso * W : 0}px)`; p.style.transform = `translateX(${scheda && !ok ? -verso * W : 0}px)`;
    setTimeout(() => {
      if (ok) { const dove = scheda ? p.id : ui.via.pop() || "home", y = p.scrollTop; c.style.transition = p.style.transition = "none"; pulisci(); ui.vai(dove, 1); p.scrollTop = y; requestAnimationFrame(() => requestAnimationFrame(() => (c.style.transition = p.style.transition = ""))); }
      else { pulisci(); ui.vai(qua, 2); } st = 0;
    }, ms + 10);
  };
  app.addEventListener("touchend", fine); app.addEventListener("touchcancel", fine);
}
/* ---- tirare giù per chiudere ----
   I fogli in basso si chiudono trascinandoli; le pagine del documento e degli strumenti tornano indietro. */
export function tiraGiu(ui, chiudi) {
  const app = document.querySelector("#app"), PAGINE = ["ed", "tool"], el = (i) => document.getElementById(i);
  let st = 0, x0, y0, d, cosa, pre, foglio, storia;
  app.addEventListener("touchstart", (e) => {
    if (st === 3) return; st = 0; if (e.touches.length > 1) return; const t = e.target;
    foglio = !!t.closest("#fb.on"); if (!foglio && document.querySelector(".fogliob.on")) return;
    cosa = foglio ? el("fb") : PAGINE.includes(ui.qui) ? t.closest("#" + ui.qui) : null; if (!cosa || cosa.scrollTop > 0) return;
    if (t.closest("input[type=range],[data-ord],#otto,.pgg,.zoomato,.attivo,.disegno,[contenteditable]")) return;
    for (let n = t; n && n !== cosa; n = n.parentElement) if (n.scrollTop > 0) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; storia = []; st = 1;
  }, { passive: true });
  app.addEventListener("touchmove", (e) => {
    if (!st || st === 3) return; const x = e.touches[0].clientX, y = e.touches[0].clientY, dx = x - x0, dy = y - y0;
    if (st === 1) {
      if (dy <= 0 || Math.abs(dx) > dy) { if (Math.hypot(dx, dy) > 6) st = 0; return; }
      e.preventDefault(); if (dy < 8) return; st = 2; // fermato subito, prima che iOS faccia rimbalzare la pagina
      cosa.classList.add("trascina");
      if (!foglio) { pre = el(ui.via[ui.via.length - 1] || "home"); pre.classList.add("trascina"); cosa.style.zIndex = 14; if (!["home", "str", "sal", "imp"].includes(pre.id)) pre.style.zIndex = 13; else el("barra").hidden = el("luce").hidden = false; }
    }
    e.preventDefault(); d = Math.max(0, dy - 8); storia.push([performance.now(), d]); if (storia.length > 4) storia.shift();
    cosa.style.transform = `translateY(${d}px)`; if (foglio) el("velo").style.opacity = Math.max(0, 1 - d / cosa.offsetHeight);
  }, { passive: false });
  const fine = (e) => {
    if (st !== 2) { if (st !== 3) st = 0; return; } st = 3;
    const [t1, d1] = storia[0] || [0, 0], v = (d - d1) / Math.max(16, performance.now() - t1), alto = foglio ? cosa.offsetHeight : app.clientHeight, ok = e.type === "touchend" && v > -0.2 && (d > Math.min(140, alto * 0.3) || (d > 30 && v > 0.45));
    const c = cosa, p = foglio ? null : pre, velo = el("velo"), fg = foglio, qua = ui.qui;
    c.classList.remove("trascina"); c.classList.add("assesta"); velo.classList.add("assesta"); c.getBoundingClientRect();
    c.style.transform = `translateY(${ok ? alto + (fg ? 20 : 0) : 0}px)`; if (fg) velo.style.opacity = ok ? 0 : 1;
    setTimeout(() => {
      const pulisci = () => { for (const s of [c, p]) if (s) { s.classList.remove("trascina", "assesta"); s.style.transform = s.style.zIndex = ""; } velo.classList.remove("assesta"); velo.style.opacity = ""; };
      if (fg) { if (ok) chiudi(); pulisci(); }
      else if (ok) { const dove = ui.via.pop() || "home", y = p.scrollTop; c.style.transition = p.style.transition = "none"; pulisci(); ui.vai(dove, 1); p.scrollTop = y; requestAnimationFrame(() => requestAnimationFrame(() => (c.style.transition = p.style.transition = ""))); }
      else { pulisci(); ui.vai(qua, 2); }
      st = 0;
    }, 190);
  };
  app.addEventListener("touchend", fine); app.addEventListener("touchcancel", fine);
}
/* ---- righe di documenti e cartelle ----
   destra = rinomina, sinistra = elimina, tieni premuto = prendi il documento e portalo su una cartella */
export function righe({ rinomina, elimina, prendi, sopra, lascia }) {
  const app = document.querySelector("#app"), L = 104; let r, b, x0, y0, st = 0, t, base = 0, d = 0, aperta, ombra;
  // le scritte colorate sono larghe solo quanto lo spazio scoperto: sotto la scheda non c'è niente che possa trasparire
  const metti = (g, x, anima) => { const k = g.querySelector("button.doc,button.voce"); g.style.setProperty("--sc", Math.abs(x) + "px"); g.classList.toggle("lento", !!anima); g.classList.toggle("dx", x > 0); g.classList.toggle("sx", x < 0); k.style.transform = x ? `translateX(${x}px)` : ""; };
  const chiudi = () => { if (aperta) { metti(aperta, 0, true); aperta = null; } };
  const fai = (g, x) => { const k = g.dataset.rg; metti(g, 0, true); aperta = null; (x > 0 ? rinomina : elimina)(k); };
  app.addEventListener("click", (e) => { const z = e.target.closest("[data-az]"); if (z) { e.stopPropagation(); return fai(z.closest(".rg"), z.dataset.az === "r" ? 1 : -1); } if (aperta) { e.stopPropagation(); e.preventDefault(); chiudi(); } }, true);
  app.addEventListener("touchstart", (e) => {
    clearTimeout(t); st = 0; if (e.touches.length > 1) return; const g = e.target.closest(".rg"); if (aperta && aperta !== g) { chiudi(); }
    if (!g || e.target.closest("[data-az]")) return; const x = e.touches[0].clientX - app.getBoundingClientRect().left; if (!g.closest(".fogliob") && (x < 24 || x > app.clientWidth - 24)) return; // il bordo cambia pagina
    r = g; b = g.querySelector("button.doc,button.voce"); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; base = aperta === g ? d : 0; st = 1;
    if (!base && g.dataset.rg.startsWith("d:") && !g.closest(".fogliob")) t = setTimeout(() => {
      if (st !== 1) return; st = 3; prendi(r.dataset.rg); ombra = b.cloneNode(true); ombra.className = "doc ombra"; app.append(ombra); r.classList.add("preso2"); segui(x0, y0);
    }, 400);
  }, { passive: true });
  const segui = (x, y) => { const a = app.getBoundingClientRect(); ombra.style.transform = `translate(${Math.max(6, Math.min(a.width - ombra.offsetWidth - 6, x - a.left - ombra.offsetWidth / 2))}px,${Math.max(4, y - a.top - 88)}px)`; const c = document.elementFromPoint(x, y)?.closest("[data-qui]"); sopra(c); };
  app.addEventListener("touchmove", (e) => {
    if (!st) return; const p = e.touches[0], dx = p.clientX - x0, dy = p.clientY - y0;
    if (st === 3) { e.preventDefault(); return segui(p.clientX, p.clientY); }
    if (st === 1) { if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) { clearTimeout(t); st = 0; return; } if (Math.abs(dx) < 9) return; clearTimeout(t); st = 2; }
    e.preventDefault(); d = base + dx; metti(r, d);
  }, { passive: false });
  const fine = (e) => {
    clearTimeout(t); const s = st; st = 0;
    if (s === 3) { r.classList.remove("preso2"); ombra.remove(); mosso = true; setTimeout(() => (mosso = false), 350); return lascia(e.type === "touchend"); }
    if (s !== 2) return; const W = r.clientWidth;
    if (Math.abs(d) > W * 0.6 && e.type === "touchend") return fai(r, d); d = Math.abs(d) > L * 0.45 ? Math.sign(d) * L : 0; metti(r, d, true); aperta = d ? r : null;
  };
  app.addEventListener("touchend", fine); app.addEventListener("touchcancel", fine);
}
/* ---- tieni premuto e sposta ---- */
let mosso=false;document.addEventListener("click",e=>{if(mosso){e.stopPropagation();e.preventDefault();mosso=false}},true);
export function sposta(g,fatto){let t,b,x0,y0,posti,on=false,cx,cy;
 const fine=()=>{clearTimeout(t);if(on){b.classList.remove('preso');b.style.transform='';g.classList.remove('tremo');on=false;mosso=true;setTimeout(()=>mosso=false,350);fatto([...g.children])}b=null};
 g.addEventListener('contextmenu',e=>e.preventDefault());g.addEventListener('touchmove',e=>{if(on)e.preventDefault()},{passive:false});
 g.addEventListener('pointerdown',e=>{b=e.target.closest('button');if(!b)return;x0=e.clientX;y0=e.clientY;const id=e.pointerId;t=setTimeout(()=>{if(!b)return;on=true;posti=[...g.children].map(k=>k.getBoundingClientRect());const r=b.getBoundingClientRect();cx=r.left+r.width/2-x0;cy=r.top+r.height/2-y0;try{g.setPointerCapture(id)}catch{}g.classList.add('tremo');b.classList.add('preso');b.style.transform='scale(1.12)';navigator.vibrate?.(10)},360)});
 g.addEventListener('pointermove',e=>{if(!b)return;if(!on){if(Math.hypot(e.clientX-x0,e.clientY-y0)>9){clearTimeout(t);b=null}return}
  const X=e.clientX+cx,Y=e.clientY+cy;let m=0,dm=1e9;posti.forEach((r,i)=>{const d=Math.hypot(r.left+r.width/2-X,r.top+r.height/2-Y);if(d<dm){dm=d;m=i}});
  const k=[...g.children],da=k.indexOf(b);if(m!==da){const pr=new Map(k.filter(z=>z!==b).map(z=>[z,z.getBoundingClientRect()]));g.insertBefore(b,m>da?k[m].nextSibling:k[m]);pr.forEach((r,z)=>{z.style.transition='none';z.style.transform='';const n=z.getBoundingClientRect();z.style.transform=`translate(${r.left-n.left}px,${r.top-n.top}px)`;requestAnimationFrame(()=>{z.style.transition='transform .22s';z.style.transform=''})})}
  const r=posti[[...g.children].indexOf(b)];b.style.transform=`translate(${X-r.left-r.width/2}px,${Y-r.top-r.height/2}px) scale(1.12)`});
 for(const v of ['pointerup','pointercancel'])g.addEventListener(v,fine)}
