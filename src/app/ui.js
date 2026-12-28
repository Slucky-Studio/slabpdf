export const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
export const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const u = (i) => `<svg><use href="#${i}"/></svg>`, ic = (c, i) => `<span class="ic ${c}">${u(i)}</span>`;
export const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem("slab-" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("slab-" + k, JSON.stringify(v)); } catch {} } };
/** Porta al centro di una fila che scorre, muovendo solo la fila (scrollIntoView sposterebbe anche la pagina intera). */
/** Ridisegna una barra cambiando solo quello che è diverso: rifarla da capo a ogni tocco, su iPhone, si sente. */
export function aggiorna(o, html) {
  const t = document.createElement("template"); t.innerHTML = html;
  const chiave = (n) => n.nodeName + (n.nodeType !== 1 ? "" : n.nodeName === "BUTTON" ? [...n.attributes].map((a) => a.name).filter((a) => a.startsWith("data-")).join() : n.className.baseVal ?? n.className);
  const giro = (ora, nuovo) => {
    const a = [...ora.childNodes], b = [...nuovo.childNodes];
    b.forEach((y, i) => {
      const x = a[i]; if (!x) return ora.append(y); if (chiave(x) !== chiave(y)) return x.replaceWith(y);
      if (x.nodeType !== 1) { if (x.data !== y.data) x.data = y.data; return; }
      for (const { name } of [...x.attributes]) if (!y.hasAttribute(name)) x.removeAttribute(name);
      for (const { name, value } of y.attributes) { const v = name === "class" && x.classList.contains("pigiato") ? value + " pigiato" : value; if (x.getAttribute(name) !== v) x.setAttribute(name, v); }
      if (x.nodeName === "INPUT") x.value = y.value;
      giro(x, y);
    });
    a.slice(b.length).forEach((x) => x.remove());
  };
  giro(o, t.content);
}
export const centraIn = (fila, x) => { if (!x) return; const a = fila.getBoundingClientRect(), b = x.getBoundingClientRect(); fila.scrollLeft += b.left + b.width / 2 - a.left - a.width / 2; };
let tn, ta;
/** Messaggio breve. Con `annulla` diventa una barra a parte, che né altri messaggi né un foglio aperto possono coprire o cancellare. */
export const nota = (t, annulla) => {
  if (annulla) return barraAnnulla(t, annulla);
  const n = $("#nota"); n.textContent = t; n.classList.add("on"); clearTimeout(tn); tn = setTimeout(() => n.classList.remove("on"), 2600 + t.length * 25);
};
export const DURATA_ANNULLA = 5000;
function barraAnnulla(t, annulla) {
  const n = $("#annullo"), b = document.createElement("button"), s = document.createElement("span"), via = () => { clearTimeout(ta); n.classList.remove("on"); };
  s.textContent = t; b.textContent = "Annulla"; b.onclick = () => { if (!n.classList.contains("on")) return; via(); annulla(); };
  let da = null; n.onpointerdown = (e) => (da = [e.clientX, e.clientY]); n.onpointermove = (e) => { if (da && Math.hypot(e.clientX - da[0], e.clientY - da[1]) > 30) { da = null; via(); } }; n.onpointerup = n.onpointercancel = () => (da = null); // si butta via trascinandola
  n.replaceChildren(s, b); $("#nota").classList.remove("on"); n.classList.add("on"); clearTimeout(ta); ta = setTimeout(via, DURATA_ANNULLA);
}
/** iOS a volte sposta tutta la pagina per la tastiera e la lascia spostata: la rimetto a posto e alzo i fogli sopra i tasti. */
export function tieniFermo() {
  const vv = window.visualViewport, su = () => { if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) { window.scrollTo(0, 0); document.documentElement.scrollTop = document.body.scrollTop = 0; } $("#app").scrollTop = 0; $("#app").scrollLeft = 0; };
  const f = () => { const k = vv ? Math.max(0, Math.round($("#app").clientHeight - vv.height)) : 0; $("#app").style.setProperty("--tast", (k > 90 ? k : 0) + "px"); su(); };
  vv?.addEventListener("resize", f); vv?.addEventListener("scroll", su); window.addEventListener("scroll", su, { passive: true }); $("#app").addEventListener("scroll", su, { passive: true });
  document.addEventListener("focusout", () => { for (const t of [0, 120, 400]) setTimeout(f, t); }); document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(f, 60); });
}
const SCHEDE = ["home", "str", "sal", "imp"], entra = {}, esce = {};
export const ui = { qui: "home", via: [], entra, esce,
  /** torna: 1 = sto tornando indietro, 2 = scorrimento annullato */
  vai(id, torna) {
    const prima = ui.qui; if (!torna && id !== prima) ui.via.push(prima); if (SCHEDE.includes(id)) ui.via = []; ui.qui = id;
    $$(".s").forEach((s) => s.classList.toggle("on", s.id === id)); if (!torna) $("#" + id).scrollTop = 0;
    const pieno = !SCHEDE.includes(id); $("#barra").hidden = $("#luce").hidden = pieno; $("#nota").classList.remove("on");
    ui.indica?.(id);
    if (prima !== id) { esce[prima]?.(id); entra[id]?.(torna); }
  },
  indietro() { ui.vai(ui.via.pop() || "home", 1); } };
export const chiudi = () => { $("#velo").classList.remove("on"); $("#fb").classList.remove("on"); document.activeElement?.blur?.(); };
export function apri(t, h, dopo, extra = "") { $("#nota").classList.remove("on"); $("#fb").innerHTML = `<header><h2>${t}</h2><div>${extra}<button class="tondo lastra" data-chiudi aria-label="Chiudi">${u("x")}</button></div></header>${h}`; $("#fb").scrollTop = 0; $("#velo").classList.add("on"); $("#fb").classList.add("on"); dopo?.($("#fb")); }
export const voce = (c, i, t, s, att) => `<button class="voce" ${att}>${ic(c, i)}<div><b>${t}</b>${s ? `<small>${s}</small>` : ""}</div></button>`;
export const chiedi1 = (t, v, ok, fai, extra = "") => apri(t, `${extra}<input class="scrivi" id="nm" value="${esc(v)}" aria-label="${esc(t)}" maxlength="80" autocomplete="off"><button class="pieno grande" id="nmok" style="margin-top:16px">${ok}</button>`, () => { $("#nmok").onclick = () => { const x = $("#nm").value.trim(); if (!x) return nota("Scrivi un nome"); chiudi(); fai(x); }; });
export const chiediPw = (n, sbagliata) => new Promise((ok) => { apri("Password", `<p class="nota2">${sbagliata ? "Password sbagliata, riprova. " : ""}${esc(n)} è protetto.</p><input class="scrivi" id="pw" type="password" autocomplete="off" aria-label="Password"><button class="pieno grande" id="pwok" style="margin-top:16px">Apri</button>`, () => { let fatto; const f = (v) => { if (!fatto) { fatto = 1; oss.disconnect(); ok(v); } }; const oss = new MutationObserver(() => { if (!$("#fb").classList.contains("on")) f(null); }); oss.observe($("#fb"), { attributes: true, attributeFilter: ["class"] }); $("#pwok").onclick = () => { const v = $("#pw").value; if (!v) return nota("Scrivi la password"); f(v); chiudi(); }; }); });
/** Menu Condividi di iOS. Va chiamato subito dopo un tocco. */
export async function condividi(file) { try { if (!navigator.canShare?.({ files: file })) throw new Error("no"); await navigator.share({ files: file }); return true; } catch (e) { if (e.name === "AbortError") return false; if (file.length === 1) { const a = document.createElement("a"); a.href = URL.createObjectURL(file[0]); a.download = file[0].name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true; } nota("Condivisione non riuscita: " + e.message); return false; } }
export const peso = (n) => (n >= 1e9 ? (n / 1e9).toLocaleString("it-IT", { maximumFractionDigits: 1 }) + " GB" : n >= 1e6 ? (n / 1e6).toLocaleString("it-IT", { maximumFractionDigits: 1 }) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB");
export const pag = (n) => (n === 1 ? "1 pagina" : n + " pagine");
export const nomeFile = (n) => n.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Documento";
