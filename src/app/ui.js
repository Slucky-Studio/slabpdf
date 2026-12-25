export const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
export const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const u = (i) => `<svg><use href="#${i}"/></svg>`, ic = (c, i) => `<span class="ic ${c}">${u(i)}</span>`;
export const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem("slab-" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("slab-" + k, JSON.stringify(v)); } catch {} } };
let tn;
export const nota = (t) => { const n = $("#nota"); n.textContent = t; n.classList.add("on"); clearTimeout(tn); tn = setTimeout(() => n.classList.remove("on"), 2600 + t.length * 25); };
const SCHEDE = ["home", "str", "sal", "imp"], entra = {}, esce = {};
export const ui = { qui: "home", via: [], entra, esce,
  /** torna: 1 = sto tornando indietro, 2 = scorrimento annullato */
  vai(id, torna) {
    const prima = ui.qui; if (!torna && id !== prima) ui.via.push(prima); if (SCHEDE.includes(id)) ui.via = []; ui.qui = id;
    $$(".s").forEach((s) => s.classList.toggle("on", s.id === id)); if (!torna) $("#" + id).scrollTop = 0;
    const pieno = !SCHEDE.includes(id); $("#barra").hidden = $("#luce").hidden = pieno; $("#nota").classList.remove("on");
    $$("#barra button").forEach((b) => (b.dataset.vai === id ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    if (prima !== id) { esce[prima]?.(id); entra[id]?.(torna); }
  },
  indietro() { ui.vai(ui.via.pop() || "home", 1); } };
export const chiudi = () => { $("#velo").classList.remove("on"); $("#fb").classList.remove("on"); document.activeElement?.blur?.(); };
export function apri(t, h, dopo) { $("#nota").classList.remove("on"); $("#fb").innerHTML = `<header><h2>${t}</h2><button class="tondo lastra" data-chiudi aria-label="Chiudi">${u("x")}</button></header>${h}`; $("#fb").scrollTop = 0; $("#velo").classList.add("on"); $("#fb").classList.add("on"); dopo?.($("#fb")); }
export const voce = (c, i, t, s, att) => `<button class="voce" ${att}>${ic(c, i)}<div><b>${t}</b>${s ? `<small>${s}</small>` : ""}</div></button>`;
export const chiedi1 = (t, v, ok, fai, extra = "") => apri(t, `${extra}<input class="scrivi" id="nm" value="${esc(v)}" aria-label="${esc(t)}" maxlength="80" autocomplete="off"><button class="pieno grande" id="nmok" style="margin-top:16px">${ok}</button>`, () => { $("#nmok").onclick = () => { const x = $("#nm").value.trim(); if (!x) return nota("Scrivi un nome"); chiudi(); fai(x); }; });
export const chiediPw = (n, sbagliata) => new Promise((ok) => { apri("Password", `<p class="nota2">${sbagliata ? "Password sbagliata, riprova. " : ""}${esc(n)} è protetto.</p><input class="scrivi" id="pw" type="password" autocomplete="off" aria-label="Password"><button class="pieno grande" id="pwok" style="margin-top:16px">Apri</button>`, () => { let fatto; const f = (v) => { if (!fatto) { fatto = 1; oss.disconnect(); ok(v); } }; const oss = new MutationObserver(() => { if (!$("#fb").classList.contains("on")) f(null); }); oss.observe($("#fb"), { attributes: true, attributeFilter: ["class"] }); $("#pwok").onclick = () => { const v = $("#pw").value; if (!v) return nota("Scrivi la password"); f(v); chiudi(); }; }); });
/** Menu Condividi di iOS. Va chiamato subito dopo un tocco. */
export async function condividi(file) { try { if (!navigator.canShare?.({ files: file })) throw new Error("no"); await navigator.share({ files: file }); return true; } catch (e) { if (e.name === "AbortError") return false; if (file.length === 1) { const a = document.createElement("a"); a.href = URL.createObjectURL(file[0]); a.download = file[0].name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true; } nota("Condivisione non riuscita: " + e.message); return false; } }
export const peso = (n) => (n >= 1e9 ? (n / 1e9).toLocaleString("it-IT", { maximumFractionDigits: 1 }) + " GB" : n >= 1e6 ? (n / 1e6).toLocaleString("it-IT", { maximumFractionDigits: 1 }) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB");
export const pag = (n) => (n === 1 ? "1 pagina" : n + " pagine");
export const nomeFile = (n) => n.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Documento";
