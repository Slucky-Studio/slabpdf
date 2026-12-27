// Service worker: offline, intestazioni per il multi-thread, privacy.
// Il guscio cambia a ogni versione e arriva tutto insieme; i motori restano (se cambi libreria, alza il numero di MOTORI).
const GUSCIO = "slab-guscio-__VERSIONE__", MOTORI = "slab-motori-1", LISTA = __GUSCIO__;
const base = new URL("./", self.location.href).href, FILE = new Set(LISTA.map((f) => new URL(f, base).href));
self.addEventListener("install", (e) => e.waitUntil(caches.open(GUSCIO).then((c) => c.addAll(LISTA.map((f) => new Request(f, { cache: "reload" }))))));
self.addEventListener("message", (e) => { if (e.data === "attiva") self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith("slab-guscio-") && k !== GUSCIO) await caches.delete(k); await (await caches.open(MOTORI)).delete(new URL("vendor/modelli/UVDoc_grid.onnx", base).href); await self.clients.claim(); })())); // modello non più usato: 31 MB liberati
const isola = (r) => {
  if (r.status === 0 || r.type === "opaqueredirect") return r;
  const h = new Headers(r.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin"); h.set("Cross-Origin-Embedder-Policy", "require-corp"); h.set("Cross-Origin-Resource-Policy", "same-origin");
  // nessuna richiesta può uscire verso altri siti: la privacy è imposta dal browser, non solo promessa
  h.set("Content-Security-Policy", "default-src 'self' blob: data:; script-src 'self' blob: 'unsafe-eval' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; form-action 'none'; base-uri 'self'");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};
async function motore(url) {
  const c = await caches.open(MOTORI), g = await c.match(url); if (g) return g;
  const r = await fetch(url); if (!r.ok) return r;
  // prima in archivio, poi letto da lì: così i file grandi non restano due volte in memoria
  try { await c.put(url, r); return (await c.match(url)) || fetch(url); } catch { return fetch(url); }
}
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  u.hash = ""; u.search = ""; const q = u.href.replace(/index\.html$/, "");
  if (u.pathname.includes("/vendor/")) return e.respondWith(motore(u.href).then(isola));
  if (FILE.has(q)) return e.respondWith(caches.open(GUSCIO).then((c) => c.match(q)).then((g) => g || fetch(e.request)).then(isola));
  e.respondWith(fetch(e.request).then(isola));
});
